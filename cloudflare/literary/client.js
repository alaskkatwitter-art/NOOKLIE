if (!window.nookLiterary) {
  window.nookLiterary = true;
  const $ = (s, root = document) => root.querySelector(s),
    raw = window.fetch.bind(window);
  const labels = [
    "Escolha uma categoria",
    "Divulgação de obra",
    "Discussão literária",
    "Recomendação de leitura",
    "Processo de escrita",
    "Atualização de capítulo",
    "Pedido de ajuda",
    "Assuntos gerais",
  ];
  const endpoint = "/api/literary",
    cards = new Map();
  let prefs,
    loaded = false,
    last = "",
    pending = false;
  const community = () =>
    location.pathname === "/feed" &&
    new URLSearchParams(location.search).has("comunidade");
  function button(text, action) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.onclick = (e) => {
      e.stopPropagation();
      action(el);
    };
    return el;
  }
  function dialog(title, html) {
    const d = document.createElement("dialog");
    d.className = "lit-dialog";
    d.setAttribute("aria-label", title);
    d.innerHTML = "<h2>" + title + "</h2>" + html + '<div role="status"></div>';
    document.body.append(d);
    d.onclose = () => d.remove();
    d.showModal();
    return d;
  }
  async function send(d, body, url = endpoint) {
    try {
      const r = await raw(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error((await r.json()).error || "Tente novamente.");
      return true;
    } catch (e) {
      $("[role=status]", d).textContent = e.message;
      return false;
    }
  }
  function settings() {
    if (!prefs || $(".lit-dialog")) return;
    const d = dialog(
      prefs.adult === null ? "Sua faixa etária" : "Preferências do feed",
      `
 <p>Guardamos apenas a faixa etária. Conteúdo +18 fica oculto até que uma pessoa adulta escolha exibi-lo.</p>
 <label>Idade<select name="age"><option value="">Selecione</option><option value="0">Tenho menos de 18 anos</option><option value="1">Tenho 18 anos ou mais</option></select></label>
 <p class="lit-note">Se você declarar menos de 18 anos, poderá confirmar sua idade de novo em 30 dias.</p>
 <div class="lit-adult"><label><input type="checkbox" name="enabled"> Exibir conteúdo +18</label><label><input type="checkbox" name="blur"> Desfocar mídias +18 no feed</label></div>
 <label><input type="checkbox" name="hidden"> Ocultar a aba Comunidade</label>
 <label>Gêneros e tags de interesse<input type="text" maxlength="250" placeholder="Ex. romance, fantasia, slow burn"></label>
 <div class="lit-bottom"></div>`,
    );
    const age = $("select", d),
      enabled = $("[name=enabled]", d),
      blur = $("[name=blur]", d),
      hidden = $("[name=hidden]", d),
      topics = $("[type=text]", d);
    age.value = prefs.adult ?? "";
    age.disabled = !prefs.canDeclare;
    age.onchange = () => ($(".lit-adult", d).hidden = age.value !== "1");
    age.onchange();
    enabled.checked = !!prefs.enabled;
    blur.checked = prefs.blur !== 0;
    hidden.checked = !!prefs.hidden;
    topics.value = prefs.topics || "";
    if (prefs.adult !== null)
      d.append(
        button(
          "Redefinir interesses e assuntos silenciados no menu",
          async () => {
            if (
              confirm("Limpar suas escolhas feitas nos posts?") &&
              (await send(d, { action: "reset" }))
            )
              location.reload();
          },
        ),
      );
    $(".lit-bottom", d).append(
      button("Salvar", async (b) => {
        if (!age.value) {
          age.focus();
          return;
        }
        b.disabled = true;
        if (
          await send(d, {
            adult: age.value === "1",
            enabled: enabled.checked,
            blur: blur.checked,
            hidden: hidden.checked,
            topics: topics.value,
          })
        ) {
          if (community() && hidden.checked) location.assign("/feed");
          else location.reload();
        } else b.disabled = false;
      }),
      button(prefs.adult === null ? "Agora não" : "Cancelar", () => d.close()),
    );
  }
  function menu(id, p) {
    const d = dialog("Ajustar recomendações", "<p></p>");
    $("p", d).textContent = labels[p?.category] || "Esta publicação";
    for (const [key, text] of Object.entries({
      yes: "Tenho interesse nisso",
      no: "Não tenho interesse nisso",
      less: "Mostrar menos publicações semelhantes",
      mute: "Silenciar assunto",
      report: "Publicação na categoria incorreta",
    })) {
      d.append(
        button(text, async (b) => {
          if (
            key === "mute" &&
            !confirm(
              "Silenciar a categoria " +
                (labels[p?.category] || "desta publicação") +
                "?",
            )
          )
            return;
          b.disabled = true;
          const report = key === "report";
          if (
            await send(
              d,
              report
                ? {
                    content_type: "post",
                    content_id: id,
                    reason: "other",
                    details:
                      "Publicação na categoria incorreta. Solicito revisão da categoria.",
                  }
                : { post: id, action: key },
              report ? "/api/reports" : endpoint,
            )
          ) {
            if (report) {
              $("[role=status]", d).textContent = "Enviado à moderação.";
              return;
            }
            if (key === "mute" || key === "no") location.reload();
            else {
              $("[role=status]", d).textContent = "Preferência salva.";
              setTimeout(() => d.close(), 750);
            }
          } else b.disabled = false;
        }),
      );
    }
    d.append(button("Fechar", () => d.close()));
  }
  async function initialize() {
    if (pending) return;
    pending = true;
    try {
      const r = await raw(endpoint, { cache: "no-store" });
      prefs = r.ok ? await r.json() : null;
      loaded = true;
      if (
        prefs?.adult === null &&
        !$("dialog[open]") &&
        !location.pathname.startsWith("/login")
      )
        settings();
      render();
    } catch {
    } finally {
      pending = false;
    }
  }
  window.fetch = async (input, init) => {
    const url = new URL(
      input instanceof Request ? input.url : input,
      location.href,
    );
    if (url.origin !== location.origin) return raw(input, init);
    const path = url.pathname;
    if (
      path === "/api/feed" &&
      community() &&
      !url.searchParams.has("scope") &&
      !url.searchParams.has("club") &&
      !url.searchParams.has("tag")
    ) {
      url.searchParams.set("scope", "community");
      input = input instanceof Request ? new Request(url, input) : url.href;
    }
    const editor = $(".nook-composer[open] .lit-category");
    if (
      editor &&
      init?.method === "POST" &&
      /^\/api\/nook-posts(\/(reposts|attachments|nookreads))?$/.test(path) &&
      init.headers &&
      new Headers(init.headers).has("x-nookcare-attempt")
    ) {
      const h = new Headers(init.headers);
      h.set("x-literary-category", editor.value);
      h.set(
        "x-literary-sensitive",
        $(".lit-mark", editor.parentElement)?.checked ? "1" : "0",
      );
      init = { ...init, headers: h };
    }
    const r = await raw(input, init);
    if (r.ok && (path === "/api/feed" || path === "/api/nook-posts/detail")) {
      try {
        const data = await r.clone().json();
        for (const p of data.posts || [data.post])
          if (p)
            cards.set(p.id, { category: p.category, sensitive: p.sensitive });
        if (cards.size > 1000)
          for (const key of [...cards.keys()].slice(0, 200)) cards.delete(key);
      } catch {}
    }
    if (r.ok && /^\/api\/auth\/(login|logout|register)$/.test(path)) {
      prefs = null;
      cards.clear();
      loaded = false;
      setTimeout(initialize, 250);
    }
    return r;
  };
  function compose(input) {
    const box = document.createElement("div");
    box.className = "lit-fields";
    box.innerHTML =
      '<select class="lit-category" aria-label="Categoria da publicação">' +
      labels
        .map((s, i) => '<option value="' + (i || "") + '">' + s + "</option>")
        .join("") +
      "</select>" +
      (prefs?.enabled
        ? '<label><input type="checkbox" class="lit-mark"> Conteúdo ou mídia +18</label>'
        : "") +
      '<small role="status"></small>';
    input.before(box);
    if (community()) $("select", box).value = "7";
  }
  document.addEventListener(
    "click",
    (e) => {
      const publish = e.target.closest?.(".nook-composer-publish");
      if (!publish || publish === pass) return;
      const root = publish.closest(".nook-composer"),
        s = $(".lit-category", root);
      if (!s) return;
      if (!s.value) {
        e.preventDefault();
        e.stopImmediatePropagation();
        $("small", s.parentElement).textContent =
          "Escolha a categoria para publicar.";
        s.focus();
        return;
      }
      const text = [...root.querySelectorAll("textarea")]
        .map((t) => t.value)
        .join(" ");
      if (
        s.value !== "7" &&
        /\b(bom dia|boa noite|boa tarde|t[oô] com fome|meu dia|fofoca|meme|t[eé]dio|algu[eé]m acordad[oa])\b/i.test(
          text,
        ) &&
        !/fic|livro|escre|obra|leitur|leitor|cap[ií]tulo|hist[oó]ria|personagem|autor/i.test(
          text,
        )
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const d = dialog(
          "Ops! Será que estamos no cantinho certo?",
          '<svg width="76" height="56" viewBox="0 0 76 56" aria-hidden="true"><path fill="#ffbad6" d="M18 49a15 15 0 0 1 0-30a20 20 0 0 1 39 0a15 15 0 0 1 0 30Z"/><path d="M27 27v3m20-3v3m-15 9q5-6 10 0" stroke="#652540" stroke-width="3" fill="none" stroke-linecap="round"/></svg><p>O NookCare sugere publicar essa conversa na Comunidade. Assim fica mais fácil encontrar as histórias no Para você.</p>',
        );
        d.append(
          button("Publicar na Comunidade", () => {
            s.value = "7";
            d.close();
            publish.click();
          }),
          button("Revisar publicação", () => d.close()),
          button("Manter categoria", () => {
            d.close();
            pass = publish;
            publish.click();
            pass = null;
          }),
        );
      }
    },
    true,
  );
  function render() {
    if (last !== location.pathname) {
      last = location.pathname;
      if (!loaded || !prefs) initialize();
    }
    if (!prefs) return;
    const expanded = $(".feed-detail[open] article.feed-post");
    const detailId = new URL(location.href).searchParams.get("post");
    if (
      expanded &&
      prefs.blur &&
      cards.get(detailId)?.sensitive &&
      !expanded.dataset.blurReady
    ) {
      expanded.dataset.blurReady = "1";
      expanded.classList.add("lit-blur");
      expanded.prepend(
        button("Revelar mídia +18", (b) => {
          expanded.classList.remove("lit-blur");
          b.remove();
        }),
      );
    }
    const nav = $(".feed-timeline-tabs");
    if (nav && !$(".lit-options", nav)) {
      const [all, following] = nav.querySelectorAll("button");
      if (all && following) {
        all.textContent = "Para você";
        if (community()) {
          all.setAttribute("aria-pressed", "false");
          all.addEventListener(
            "click",
            (e) => {
              e.stopImmediatePropagation();
              location.assign("/feed");
            },
            true,
          );
          following.addEventListener("click", () => {
            history.replaceState(history.state, "", "/feed");
            $(".lit-community", nav)?.setAttribute("aria-pressed", "false");
          });
        }
        if (!prefs.hidden) {
          const c = button("Comunidade", () =>
            location.assign("/feed?comunidade=1"),
          );
          c.className = "lit-community";
          c.setAttribute("aria-pressed", String(community()));
          following.after(c);
        }
        const options = button("Preferências", settings);
        options.className = "lit-options";
        nav.append(options);
      }
    }
    const h = location.pathname.startsWith("/configuracoes") && $("main h1");
    if (h && !$(".lit-config")) {
      const b = button("Feed, idade e conteúdo sensível", settings);
      b.className = "lit-config";
      h.after(b);
    }
    for (const input of document.querySelectorAll(
      ".nook-composer[open] .nook-composer-text",
    )) {
      if (!$(".lit-category", input.closest(".nook-composer"))) compose(input);
    }
    for (const a of document.querySelectorAll(
      '.feed-post a[aria-label="Abrir publicação"]:not([data-lit])',
    )) {
      const id = new URL(a.href).searchParams.get("post"),
        p = cards.get(id);
      if (!id || a.dataset.lit === id) continue;
      a.dataset.lit = id;
      const parent = a.closest("article");
      const b = button("•••", () => menu(id, p));
      b.className = "lit-more";
      b.setAttribute("aria-label", "Preferências desta publicação");
      a.after(b);
      if (p?.category) {
        const label = document.createElement("small");
        label.className = "lit-label";
        label.textContent = labels[p.category] + (p.sensitive ? " · +18" : "");
        $(".feed-post-identity", parent)?.after(label);
        if (p.sensitive && prefs.blur) {
          parent.classList.add("lit-blur");
          label.after(
            button("Revelar mídia +18", (b) => {
              parent.classList.remove("lit-blur");
              b.remove();
            }),
          );
        }
      }
    }
  }
  let pass = null;
  function start() {
    const style = document.createElement("style");
    style.textContent = `
 .lit-dialog{box-sizing:border-box;width:min(92vw,410px);max-height:86dvh;overflow:auto;border:1px solid #ffffff25;border-radius:24px;background:var(--ui-surface,#251b25);color:var(--ui-text,#fff);padding:23px;margin:auto;box-shadow:0 18px 70px #0005;font:inherit;font-size:15px}
 .lit-dialog::backdrop{background:#100910a6;backdrop-filter:blur(4px)}
 .lit-dialog h2{font-size:21px;font-weight:800;line-height:1.25;margin-bottom:12px}
 .lit-dialog p,.lit-dialog label,.lit-fields label{display:block;margin:10px 0;line-height:1.45}
 .lit-dialog button,.lit-config,.lit-dialog select,.lit-fields select,.lit-dialog input[type=text]{display:block;box-sizing:border-box;width:100%;font:inherit;font-size:14px;border:1px solid #ae81974d;border-radius:15px;padding:11px;margin:7px 0;background:var(--ui-surface,#32212d);color:var(--ui-text,#fff)}
 .lit-dialog button,.lit-config{font-weight:650;cursor:pointer}
 .lit-dialog button:hover,.lit-dialog button:focus-visible,.lit-dialog .lit-bottom button:first-child{background:#ffbad6;color:#40152c}
 .lit-dialog input[type=checkbox],.lit-fields input{accent-color:#d96595}
 .lit-note,.lit-fields,.lit-label{font-size:13px;line-height:1.4}
 .lit-fields select{max-width:100%;min-width:0}
 .lit-label,.lit-more,.lit-fields small,.lit-dialog [role=status]{color:var(--ui-accent,#ffbad6)}
 .lit-more{min-width:36px;min-height:36px;letter-spacing:1px}
 .lit-label{display:block;margin:5px 0 10px}
 .lit-blur :is(img,video,canvas,iframe){visibility:hidden!important}
 .lit-blur .feed-post-identity img{visibility:visible!important}
 .feed-timeline-tabs:has(.lit-options)>*{padding-inline:9px;font-size:13px}
 `;
    document.head.append(style);
    let queued = false;
    new MutationObserver(() => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          render();
        });
      }
    }).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "href"],
    });
    initialize();
  }
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}
