const $ = (s) => document.querySelector(s),
  app = $("#app"),
  err = $("#error");
const q = new URLSearchParams(location.search),
  id = q.get("id"),
  tab = q.get("tab") || "open",
  offset = Math.max(0, Number(q.get("offset")) | 0);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const link = (s) => "/nookcast?id=" + encodeURIComponent(s);
const state = {
  yes: "No elenco",
  no: "Não selecionado",
  pending: "Em análise",
};
const icons = {
  open: "M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zM15 5v2m0 4v2m0 4v2",
  mine: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  sent: "M8 5H5v16h14V5h-3M8 3h8v5H8zM9 14l2 2 4-4",
  create: "M12 5v14M5 12h14",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  user: "M4 21v-2a8 5 0 0 1 16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  link: "M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2m2 7a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2",
};
const icon = (k, n = 18) =>
  `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
const art = `<svg aria-hidden="true" class="art" viewBox="0 0 280 180">
<defs><linearGradient id="ink" x2=".8" y2="1"><stop stop-color="#ffe0ec"/><stop offset="1" stop-color="#ff83b9"/></linearGradient>
<path id="ticket" d="M12 0H163Q175 0 175 12V36a12 12 0 0 0 0 24V84Q175 96 163 96H12Q0 96 0 84V60a12 12 0 0 0 0-24V12Q0 0 12 0Z"/>
<path id="spark" d="M0-13Q1 0 10 0Q1 1 0 13Q-1 1-10 0Q-1-1 0-13"/></defs>
<g transform="translate(65 25) rotate(13 88 48)"><use href="#ticket" fill="#b098fe"/><rect x="10" y="9" rx="9" width="155" height="78" stroke="#624677" stroke-width="2" fill="none"/></g>
<g transform="translate(38 52) rotate(-13 88 48)"><use href="#ticket" fill="#7b3f68" y="5"/><use href="#ticket" fill="url(#ink)"/>
<path d="M121 0V96" stroke="#9c517a" stroke-width="2" stroke-dasharray="5 5"/>
<path d="M60 15 70 36 94 39 76 55 81 79 60 67 39 79 44 55 26 39 50 36Z" fill="#753756" stroke="#753756" stroke-linejoin="round" stroke-width="4"/>
<path d="M137 20h22m-22 5h22m-22 4h22m-22 8h22m-22 3h22m-22 6h22m-22 6h22m-22 8h22m-22 4h22m-22 8h22" stroke="#773956" stroke-width="2"/></g>
<g fill="#fff2da"><use href="#spark" x="34" y="34"/><use href="#spark" x="247" y="141"/><use href="#spark" x="188" y="160"/><circle cx="16" cy="62" r="3"/><circle cx="258" cy="77" r="3"/></g></svg>`;
const hero = (
  title = "Nook<span>Cast</span>",
  desc = "Encontre um papel para seu personagem ou monte o elenco da sua história.",
) =>
  `<div class="hero"><div class="eyebrow">${icon("open")} Apply Fics</div><h1>${title}</h1><p>${desc}</p>${art}</div>`;
const nav =
  '<nav class="tabs" aria-label="NookCast">' +
  Object.entries({
    open: "Seleções",
    mine: "Minhas obras",
    sent: "Inscrições",
    create: "Criar Apply Fic",
  })
    .map(
      ([k, t]) =>
        `<a href="?tab=${k}" ${!id && tab === k ? 'aria-current="page"' : ""} class="${k === "create" ? "primary" : !id && tab === k ? "active" : ""}">${icon(k)}${t}</a>`,
    )
    .join("") +
  "</nav>";
function empty(k, title, desc, href, label) {
  return `<section class="empty"><span class="icon">${icon(k, 28)}</span><h2>${title}</h2><p>${desc}</p><a class="btn" href="${href}">${label} ${icon("arrow")}</a></section>`;
}
let viewer,
  busy = false;
async function api(body) {
  const res = await fetch(
    "/nookcast/api" + location.search,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, viewer }),
        }
      : {},
  );
  if (res.status === 401) {
    app.innerHTML =
      hero() +
      empty(
        "user",
        "Entre para participar",
        "Use sua conta do Nooklie para ver as seleções e enviar fichas.",
        "/login",
        "Entrar no Nooklie",
      );
    throw Error("");
  }
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
async function save(body) {
  if (busy) return;
  busy = true;
  err.textContent = "";
  try {
    const data = await api(body);
    location.assign(link(data.id));
  } catch (e) {
    err.textContent = e.message;
    busy = false;
  }
}
function pager(more, n) {
  const page = (x) =>
    id
      ? link(id) + "&offset=" + x
      : "?tab=" + encodeURIComponent(tab) + "&offset=" + x;
  return `<nav>${offset ? `<a href="${page(Math.max(0, offset - n))}">Anterior</a>` : ""}${more ? `<a href="${page(offset + n)}">Próxima</a>` : ""}</nav>`;
}
function list(calls) {
  const key = ["sent", "mine"].includes(tab) ? tab : "open";
  const info = {
    open: [
      "Explore as histórias",
      "Nenhuma seleção aberta",
      "Quando alguém abrir vagas, as histórias aparecerão aqui.",
      "?tab=create",
      "Abrir uma seleção",
    ],
    sent: [
      "Minhas inscrições",
      "Você ainda não enviou fichas",
      "Escolha uma história para inscrever seu primeiro personagem.",
      "?tab=open",
      "Explorar seleções",
    ],
    mine: [
      "Minhas obras",
      "Seu elenco começa aqui",
      "Escolha uma obra e conte quais personagens você procura.",
      "?tab=create",
      "Criar Apply Fic",
    ],
  }[key];
  app.innerHTML =
    hero() +
    nav +
    (calls.length
      ? `<h2>${info[0]}</h2><div class="grid">${calls
          .slice(0, 20)
          .map((c) => {
            const roles = JSON.parse(c.roles),
              total = roles.reduce((sum, r) => sum + r.n, 0),
              n = total - c.filled;
            const live = c.opened && n > 0;
            return `<a href="${link(c.id)}"><article><div class="row spread"><span class="icon">${icon(key, 22)}</span><span class="chip ${live ? "live" : ""}">${state[c.state] || (!c.opened ? "Encerrada" : n ? "Inscrições abertas" : "Elenco completo")}</span></div><h2>${esc(c.title)}</h2><small>@${esc(c.username)} · ${esc(c.rating)}</small><p>${esc(c.pitch)}</p><div class="meta"><div class="row spread"><b>${n === 1 ? "1 vaga livre" : n + " vagas livres"}</b>${icon("arrow")}</div><progress aria-label="Vagas livres" max="${total}" value="${n}"></progress></div></article></a>`;
          })
          .join("")}</div>`
      : empty(key, ...info.slice(1))) +
    pager(calls.length > 20, 20);
}
function create(stories) {
  app.innerHTML =
    hero(
      "Criar Apply Fic",
      "Monte a ficha e escolha os papéis da sua história.",
    ) + nav;
  if (!stories.length) {
    app.innerHTML += empty(
      "mine",
      "Escolha uma história primeiro",
      "Cada obra do seu perfil público pode ter uma seleção. Se já abriu uma, consulte Minhas obras.",
      "/criar",
      "Criar história",
    );
    return;
  }
  app.innerHTML += `<form><h2><span class="step">1</span>Chamada pública</h2><p>Uma seleção por obra do seu perfil público. <a href="/criar">Criar história</a></p><label>História<select required name="story"><option value="">Escolha uma obra</option>${stories.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join("")}</select></label>
 <small>Mesmo se a obra for um rascunho, a chamada ficará visível para a comunidade. Os capítulos seguem privados até a publicação.</small>
 <label>Título da seleção<input name="title" required maxlength="90" placeholder="Ex. O último baile"></label>
 <label>Enredo e regras<textarea name="pitch" required maxlength="1500" placeholder="Conte onde a história se passa e quais personagens você procura."></textarea></label>
 <h3><span class="step">2</span>Papéis e vagas</h3><small>Indique de quantos personagens precisa para cada papel.</small><div id="roles"></div><button type="button" data-add="roles">+ Adicionar papel</button>
 <h3><span class="step">3</span>Ficha de personagem</h3><p>O nome já está incluído. Todas as perguntas são obrigatórias. Peça apenas informações fictícias.</p><div id="questions"></div><button type="button" data-add="questions">+ Adicionar pergunta</button>
 <p>Revise antes de abrir. Os papéis e as perguntas ficam fixos após a abertura.</p><button type="submit">Abrir inscrições</button></form>`;
  function field(k, v = "") {
    const box = $("#" + k),
      r = k === "roles";
    if (box.children.length >= (r ? 15 : 12)) {
      err.textContent = r ? "Limite de 15 papéis." : "Limite de 12 perguntas.";
      return;
    }
    err.textContent = "";
    box.insertAdjacentHTML(
      "beforeend",
      `<div class="field ${r ? "" : "q"}"><input aria-label="${r ? "Papel" : "Pergunta"}" name="${k}" required maxlength="${r ? 80 : 120}" placeholder="${r ? "Ex. Rival" : "O que deseja saber?"}" value="${esc(v)}">${r ? '<input aria-label="Vagas" type="number" required name="n" min="1" max="30" value="1">' : ""}<button type="button" aria-label="Remover">×</button></div>`,
    );
    box.lastElementChild.querySelector("button").onclick = (e) => {
      if (box.children.length > 1) e.target.parentNode.remove();
      else box.querySelector("input").focus();
    };
  }
  field("roles");
  for (const v of [
    "Como é a personalidade do personagem?",
    "Qual é a história dele?",
  ])
    field("questions", v);
  document
    .querySelectorAll("[data-add]")
    .forEach((el) => (el.onclick = () => field(el.dataset.add)));
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    save({
      action: "create",
      story: f.get("story"),
      title: f.get("title"),
      pitch: f.get("pitch"),
      roles: f
        .getAll("roles")
        .map((label, i) => ({ label, n: +f.getAll("n")[i] })),
      questions: f.getAll("questions"),
    });
  };
}
function detail({ call: c, entries, cast, counts, owner }) {
  const left = c.roles.map(
    (r, i) => r.n - (counts.find((t) => t.role === i)?.n || 0),
  );
  const role = (i) => esc(c.roles[i].label);
  const answers = (e) =>
    JSON.parse(e.answers)
      .map(
        (a, i) =>
          `<div class="answer"></div><strong>${esc(c.questions[i])}</strong><p>${esc(a)}</p>`,
      )
      .join("");
  const total = left.reduce((a, b) => a + b, 0);
  app.innerHTML = `${nav}<div class="intro"><span class="eyebrow">NookCast · ${!c.opened ? "Inscrições encerradas" : total ? "Inscrições abertas" : "Elenco completo"}</span><h1>${esc(c.title)}</h1><p>@${esc(c.username)} · ${esc(c.rating)}</p></div>
 <section><p>${esc(c.pitch)}</p><div class="row"><button id="share">${icon("link")} Copiar link</button>${c.published ? `<a class="btn" href="/historia/${encodeURIComponent(id)}">Ler história</a>` : ""}${owner ? `<button data-action="${c.opened ? "close" : "open"}">${c.opened ? "Encerrar" : "Reabrir"} inscrições</button><a href="/editar-historia/${encodeURIComponent(id)}">Editar obra</a>` : ""}</div>
 <h3>Papéis e vagas</h3>${c.roles.map((r, i) => `<div class="slot"><strong>${role(i)}</strong><b>${left[i]} de ${r.n} livres</b></div><progress aria-label="Vagas livres" value="${left[i]}" max="${r.n}"></progress>`).join("")}</section>`;
  if (owner) {
    app.innerHTML +=
      "<h2 class=intro>Fichas em análise</h2><br>" +
      (entries
        .slice(0, 10)
        .map(
          (e) =>
            `<article><small>@${esc(e.username)} · ${role(e.role)}</small><h2>${esc(e.name)}</h2>${answers(e)}<div class="row">${left[e.role] ? `<button class="primary" data-action="yes" data-entry="${esc(e.id)}">Aprovar</button>` : "Sem vagas"}<button data-action="no" data-entry="${esc(e.id)}">Recusar</button></div></article>`,
        )
        .join("") || "<p>Nenhuma ficha pendente.</p>") +
      pager(entries.length > 10, 10);
  } else if (entries.length) {
    const e = entries[0];
    app.innerHTML += `<section><b>${state[e.status]}</b><h2>${esc(e.name)} · ${role(e.role)}</h2><details><summary>Minha ficha</summary>${answers(e)}</details></section>`;
  } else if (c.opened && left.some((n) => n > 0)) {
    app.innerHTML += `<form><h2>Inscrever personagem</h2><p>Uma ficha por pessoa nesta história. Só você e o autor podem ler as respostas. Se aprovado, o nome fictício e o papel aparecem no elenco.</p><label>Papel<select name="role">${left.map((n, i) => (n ? `<option value="${i}">${role(i)}</option>` : "")).join("")}</select></label><label>Nome do personagem<input required maxlength="70" name="name"></label>${c.questions.map((v) => `<label>${esc(v)}<textarea required name="answer" maxlength="1500"></textarea></label>`).join("")}<small>Use apenas dados fictícios. Revise sua ficha antes de enviar.</small><p><button type="submit">Enviar ficha</button></p></form>`;
  }
  app.innerHTML +=
    '<section id="elenco"><h2>Elenco oficial</h2>' +
    (cast
      .map(
        (e) =>
          `<div class="member"><span class="icon">${icon("user")}</span><div><b>${esc(e.name)}</b><small>${role(e.role)}</small></div></div>`,
      )
      .join("") || "<p>Os personagens aprovados aparecerão aqui.</p>") +
    "</section>";
  $("#share").onclick = async (e) => {
    const url = location.origin + link(id);
    try {
      await navigator.clipboard.writeText(url);
      e.target.textContent = "Link copiado";
    } catch {
      err.textContent = url;
    }
  };
  if ($("form"))
    $("form").onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      save({
        action: "apply",
        role: +f.get("role"),
        name: f.get("name"),
        answers: f.getAll("answer"),
      });
    };
  document.querySelectorAll("[data-action]").forEach(
    (el) =>
      (el.onclick = () => {
        if (
          !el.dataset.entry ||
          confirm(
            el.textContent +
              " este personagem? A decisão será enviada por notificação.",
          )
        )
          save(el.dataset);
      }),
  );
}
api()
  .then((d) => {
    viewer = d.viewer;
    if (id) detail(d);
    else if (tab === "create") create(d.stories);
    else list(d.calls);
  })
  .catch((e) => {
    if (e.message)
      app.textContent = e.message + " Volte para a lista em /nookcast.";
  });
