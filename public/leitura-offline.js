const path = '/leitura-offline.html';
const main = document.getElementById('main');
const status = document.getElementById('status');

function create(tag, text, parent) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}

function readingLink(id, chapter) {
  const query = new URLSearchParams({ story: id });
  if (chapter) query.set('chapter', chapter);
  return path + '?' + query;
}

async function request(action, id, chapter) {
  const registration = await navigator.serviceWorker?.getRegistration();
  const worker = navigator.serviceWorker?.controller || registration?.active;
  if (!worker) {
    if (action === 'list') return { entries: [], limit: 50 };
    throw Error('Esta história não está salva neste dispositivo.');
  }
  const channel = new MessageChannel();
  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Não foi possível acessar as histórias salvas.')), 5000);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.error) reject(Error(data.error));
        else resolve(data);
      };
      worker.postMessage({ type: 'nooklie-offline', action, id, chapter }, [channel.port2]);
    });
  } finally {
    channel.port1.close();
  }
}

async function showShelf() {
  const { entries, limit } = await request('list');
  const list = document.getElementById('stories') || create('ul', '', main);
  list.id = 'stories';
  list.replaceChildren();
  status.textContent = entries.length
    ? entries.length + ' de ' + limit + ' histórias salvas neste dispositivo.'
    : 'Nenhuma história salva. Abra uma história com internet e toque em “Salvar para ler offline”.';
  for (const entry of entries.sort((a, b) => b.savedAt - a.savedAt)) {
    const row = create('li', '', list);
    const info = create('div', '', row);
    const link = create('a', entry.title, info);
    link.href = readingLink(entry.id);
    create('small', '@' + entry.author + ' · ' + entry.count + (entry.count === 1 ? ' capítulo' : ' capítulos'), info);
    const remove = create('button', 'Remover', row);
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remover ' + entry.title + ' da leitura offline');
    remove.onclick = async () => {
      remove.disabled = true;
      try {
        await request('remove', entry.id);
        await showShelf();
        (list.querySelector('a') || main.querySelector('h1')).focus();
      } catch (error) {
        status.textContent = error.message;
        remove.disabled = false;
      }
    };
  }
  main.querySelector('h1').tabIndex = -1;
}

async function showChapter(id, chapter) {
  const { book, chapters, selected } = await request('read', id, chapter);
  const title = main.querySelector('h1');
  const back = document.querySelector('header a');
  back.textContent = 'Histórias offline';
  back.href = path;
  title.textContent = book.title;
  document.title = selected.title + ' · Nooklie';
  const rating = book.rating && (/^\d+$/.test(book.rating) ? book.rating + '+' : book.rating);
  status.textContent = '@' + book.author + (rating ? ' · Classificação ' + rating : '');
  if (book.warnings) create('p', 'Avisos de conteúdo: ' + book.warnings, main);
  const label = create('label', 'Capítulos', main);
  const select = create('select', '', label);
  for (const item of chapters) {
    const option = create('option', item.title, select);
    option.value = item.id;
  }
  select.value = selected.id;
  select.onchange = () => location.assign(readingLink(book.id, select.value));
  create('h2', selected.title, main);
  const article = create('article', '', main);
  // The book endpoint sanitizes this HTML and strips links and remote media.
  article.innerHTML = selected.html;

  const footer = create('footer', '', main);
  const index = chapters.findIndex(item => item.id === selected.id);
  const previous = chapters[index - 1];
  const next = chapters[index + 1];
  if (previous) create('a', 'Capítulo anterior', footer).href = readingLink(book.id, previous.id);
  if (next) create('a', 'Próximo capítulo', footer).href = readingLink(book.id, next.id);
}

const query = new URLSearchParams(location.search);
const id = location.pathname === path && query.get('story');
const view = id ? showChapter(id, query.get('chapter')) : showShelf();
view.catch(error => {
  status.textContent = error.message;
  if (id) create('a', 'Abrir histórias offline', main).href = path;
});
