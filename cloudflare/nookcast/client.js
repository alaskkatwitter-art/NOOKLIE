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
const nav =
  "<nav>" +
  Object.entries({
    open: "Seleções",
    mine: "Minhas obras",
    sent: "Inscrições",
    create: "+ Criar Apply Fic",
  })
    .map(
      ([k, t]) =>
        `<a href="?tab=${k}" class="${!id && tab === k ? "active" : ""}">${t}</a>`,
    )
    .join("") +
  "</nav>";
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
      '<h1>NookCast</h1><p>Entre no Nooklie para descobrir histórias e inscrever seu personagem.</p><a class="btn primary" href="/login">Entrar no Nooklie</a>';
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
  app.innerHTML =
    "<b>NOOKLIE / APPLY FICS</b><h1>NookCast</h1><p>Crie um personagem para a história de alguém ou encontre o elenco da sua.</p>" +
    nav +
    '<div class="grid">' +
    (calls
      .slice(0, 20)
      .map((c) => {
        const n =
          JSON.parse(c.roles).reduce((sum, r) => sum + r.n, 0) - c.filled;
        return `<a href="${link(c.id)}"><article><small>@${esc(c.username)} · ${esc(c.rating)}</small><h2>${esc(c.title)}</h2><p>${esc(c.pitch)}</p><b>${state[c.state] || (!c.opened ? "Inscrições encerradas" : n ? n + " vaga(s) disponíveis" : "Elenco completo")} →</b></article></a>`;
      })
      .join("") ||
      "<section><h2>" +
        ({
          mine: "Você ainda não abriu uma seleção.",
          sent: "Você ainda não enviou fichas.",
        }[tab] || "Nenhuma seleção aberta por enquanto.") +
        '</h2><a href="?tab=create">Criar Apply Fic →</a></section>') +
    "</div>" +
    pager(calls.length > 20, 20);
}
function create(stories) {
  app.innerHTML =
    "<h1>Criar Apply Fic</h1>" +
    nav +
    '<p>Escolha uma história do seu perfil público ou <a href="/criar">crie uma história</a> e volte aqui. Cada obra pode ter uma seleção.</p>';
  if (!stories.length) {
    app.innerHTML +=
      '<section>Nenhuma história disponível. Confira também <a href="?tab=mine">Minhas obras</a>.</section>';
    return;
  }
  app.innerHTML += `<form><h2>1. Chamada pública</h2><label>História<select required name="story"><option value="">Escolha uma obra</option>${stories.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join("")}</select></label>
 <small>Mesmo se a obra for um rascunho, a chamada ficará visível para a comunidade. Os capítulos seguem privados até a publicação.</small>
 <label>Título da seleção<input name="title" required maxlength="90" placeholder="Ex. O último baile"></label>
 <label>Enredo e regras<textarea name="pitch" required maxlength="1500" placeholder="Conte onde a história se passa e quais personagens você procura."></textarea></label>
 <h3>2. Papéis e número de vagas</h3><div id="roles"></div><button type="button" data-add="roles">+ Papel</button>
 <h3>3. Ficha de personagem</h3><p>O nome já está incluído. Todas as perguntas são obrigatórias. Peça apenas informações fictícias.</p><div id="questions"></div><button type="button" data-add="questions">+ Pergunta</button>
 <p>Revise antes de abrir. Os papéis e as perguntas ficam fixos após a abertura.</p><button type="submit">Abrir inscrições</button></form>`;
  function field(k, v = "") {
    const box = $("#" + k),
      r = k === "roles";
    if (box.children.length >= (r ? 15 : 12)) return;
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
      .map((a, i) => `<strong>${esc(c.questions[i])}</strong><p>${esc(a)}</p>`)
      .join("");
  app.innerHTML = `<b>NOOKCAST · ${c.opened ? "INSCRIÇÕES ABERTAS" : "INSCRIÇÕES ENCERRADAS"}</b><h1>${esc(c.title)}</h1><p>@${esc(c.username)} · ${esc(c.rating)}</p>${nav}
 <section><p>${esc(c.pitch)}</p><div class="row"><button id="share">Copiar link</button>${c.published ? `<a class="btn" href="/historia/${encodeURIComponent(id)}">Ler história</a>` : ""}${owner ? `<button data-action="${c.opened ? "close" : "open"}">${c.opened ? "Encerrar" : "Reabrir"} inscrições</button><a href="/editar-historia/${encodeURIComponent(id)}">Editar obra</a>` : ""}</div>
 <h3>Vagas</h3>${c.roles.map((r, i) => `<p class="row spread"><strong>${role(i)}</strong><b>${left[i]} de ${r.n} livres</b></p>`).join("")}</section>`;
  if (owner) {
    app.innerHTML +=
      "<h2>Fichas em análise</h2>" +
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
      .map((e) => `<p><b>${esc(e.name)}</b> · ${role(e.role)}</p>`)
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
