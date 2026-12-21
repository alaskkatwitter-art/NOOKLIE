const status = document.querySelector('#status');
const list = document.querySelector('#documents');
const reader = document.querySelector('#document');
const title = document.querySelector('#title');
const text = document.querySelector('#text');
let locked = false;

navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (data?.type !== 'nookdocs-offline-lock') return;
  locked = true;
  list.replaceChildren();
  reader.hidden = true;
  title.textContent = '';
  text.textContent = '';
  status.textContent = 'Sua sessão mudou. Reabra o leitor para acessar seus documentos.';
});

async function offline(action, id) {
  const worker = navigator.serviceWorker?.controller || (await navigator.serviceWorker?.getRegistration())?.active;
  if (locked) throw Error('Sua sessão mudou. Reabra o leitor para acessar seus documentos.');
  if (!worker) throw Error('Nenhuma cópia offline está disponível.');
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.close();
      reject(Error('Não foi possível acessar as cópias offline.'));
    }, 4000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timer);
      channel.port1.close();
      if (locked) reject(Error('Sua sessão mudou. Reabra o leitor para acessar seus documentos.'));
      else if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    worker.postMessage({ type: 'nookdocs-offline', action, id }, [channel.port2]);
  });
}

async function load() {
  const { entries } = await offline('list');
  if (!entries.length) status.textContent = 'Nenhum documento salvo neste dispositivo.';
  for (const entry of entries) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = entry.title;
    const show = async () => {
      try {
        const { document: copy } = await offline('read', entry.id);
        if (!copy) throw Error('Esta cópia não está disponível.');
        status.textContent = '';
        title.textContent = copy.title;
        text.textContent = copy.body.replace(/^!\[([^\]\n]*)\]\(\/api\/nookdocs\/images\/[^\n]+\)$/gm, '[Imagem: $1]');
        reader.hidden = false;
        title.focus();
      } catch (failure) {
        reader.hidden = true;
        status.textContent = failure.message;
      }
    };
    button.addEventListener('click', show);
    if (new URLSearchParams(location.search).get('id') === entry.id) void show();
    item.append(button);
    list.append(item);
  }
}
load().catch(failure => { status.textContent = failure.message; });
