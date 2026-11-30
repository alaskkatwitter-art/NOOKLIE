self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('push', event => {
  let preview;
  try {
    preview = event.data?.json();
  } catch {
    preview = null;
  }
  const title = typeof preview?.title === 'string' && preview.title ? 'Nooklie · ' + preview.title : 'Nooklie';
  const body = typeof preview?.body === 'string' && preview.body ? preview.body : 'Você tem novidades na sua central de notificações.';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/nooklie-push-cloud.png',
    badge: '/nooklie-push-cloud.png',
    tag: 'nooklie-inbox',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = new URL('/notificacoes', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const inbox = windows.find(client => client.url === destination);
    if (inbox) {
      await inbox.navigate(destination);
      await inbox.focus();
    } else {
      await self.clients.openWindow(destination);
    }
  })());
});
const offlinePage = '/leitura-offline.html';
const offlineScript = '/leitura-offline.js';
const offlineCache = 'nooklie-offline-shell-v1';
const offlineLimit = 50;
const storyId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
let sessionRevision = 0;

function openOfflineDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('nooklie-offline-reading', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('shelf', { keyPath: 'id' });
      request.result.createObjectStore('books', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function offlineTransaction(mode, run) {
  const database = await openOfflineDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(['shelf', 'books'], mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      run(transaction.objectStore('shelf'), transaction.objectStore('books'), value => { result = value; });
    });
  } finally {
    database.close();
  }
}

async function prepareOfflinePage() {
  const cache = await caches.open(offlineCache);
  if (!(await cache.match(offlinePage)) || !(await cache.match(offlineScript))) {
    await cache.addAll([offlinePage, offlineScript]);
  }
}

async function saveOfflineBook(id) {
  const revision = sessionRevision;
  const response = await fetch('/api/stories/' + id + '/book?offline=1', {
    cache: 'no-store',
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json();
  if (!response.ok) return { error: data.error };
  const { accountId, chapters, ...book } = data;
  if (book.id !== id || !accountId || !Array.isArray(chapters) || !chapters.length) {
    return { error: 'Não foi possível preparar esta história para leitura offline.' };
  }
  await prepareOfflinePage();

  return offlineTransaction('readwrite', (shelf, books, done) => {
    const request = shelf.getAll();
    request.onsuccess = () => {
      if (revision !== sessionRevision) {
        done({ error: 'Sua sessão mudou. Tente novamente.' });
        return;
      }
      const entries = request.result;
      const sameAccount = !entries.length || entries[0].accountId === accountId;
      const previous = sameAccount && entries.find(entry => entry.id === id);
      if (sameAccount && !previous && entries.length >= offlineLimit) {
        done({ error: 'Você chegou a 50 histórias. Remova uma na Biblioteca offline para salvar outra.' });
        return;
      }
      if (!sameAccount) {
        shelf.clear();
        books.clear();
      }
      shelf.put({ ...book, accountId, count: chapters.length, savedAt: Date.now(), chapter: previous?.chapter ?? null });
      books.put({ id, chapters });
      done({ saved: true });
    };
  });
}

function changeOfflineAccount(accountId) {
  sessionRevision++;
  return offlineTransaction('readwrite', (shelf, books) => {
    const request = shelf.openCursor();
    request.onsuccess = () => {
      if (!request.result || request.result.value.accountId === accountId) return;
      shelf.clear();
      books.clear();
    };
  });
}

async function offlineCommand({ action, id, chapter }) {
  if (action === 'list') {
    const entries = await offlineTransaction('readonly', (shelf, books, done) => {
      const request = shelf.getAll();
      request.onsuccess = () => done(request.result);
    });
    return { entries, limit: offlineLimit };
  }
  if (typeof id !== 'string' || !storyId.test(id)) return { error: 'História inválida.' };
  if (action === 'save') return saveOfflineBook(id.toLowerCase());
  if (action === 'remove') return offlineTransaction('readwrite', (shelf, books, done) => {
    shelf.delete(id);
    books.delete(id);
    done({ removed: true });
  });
  if (action === 'read') return offlineTransaction('readwrite', (shelf, books, done) => {
    const details = shelf.get(id);
    const content = books.get(id);
    content.onsuccess = () => {
      if (!details.result || !content.result) {
        done({ error: 'Esta história não está salva neste dispositivo.' });
        return;
      }
      const chapters = content.result.chapters;
      const selected = chapters.find(item => item.id === (chapter || details.result.chapter)) || chapters[0];
      if (details.result.chapter !== selected.id) shelf.put({ ...details.result, chapter: selected.id });
      done({
        book: details.result,
        chapters: chapters.map(item => ({ id: item.id, title: item.title })),
        selected,
      });
    };
  });
  return { error: 'Ação indisponível.' };
}

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port || event.data?.type !== 'nooklie-offline') return;
  event.waitUntil((async () => {
    try {
      port.postMessage(await offlineCommand(event.data));
    } catch (error) {
      port.postMessage({ error: error?.name === 'QuotaExceededError'
        ? 'Libere espaço no dispositivo para salvar esta história.'
        : 'Não foi possível concluir. Verifique a conexão e tente novamente.' });
    }
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin) return;

  if ((request.method === 'POST' && ['/api/auth/login', '/api/auth/logout', '/api/auth/signup'].includes(pathname)) ||
      (request.method === 'DELETE' && pathname === '/api/auth/account')) {
    event.respondWith((async () => {
      const response = await fetch(request);
      if (response.ok) {
        let accountId = null;
        if (pathname === '/api/auth/login') {
          const { user } = await response.clone().json();
          accountId = user?.id;
        }
        await changeOfflineAccount(accountId).catch(() => {});
      }
      return response;
    })());
    return;
  }

  if (request.method !== 'GET') return;
  if (pathname === offlinePage || pathname === offlineScript) {
    event.respondWith(fetch(request).catch(async () => await caches.match(pathname, { cacheName: offlineCache }) || Response.error()));
  } else if (request.mode === 'navigate' && (pathname === '/' || /^\/biblioteca\/?$/.test(pathname))) {
    event.respondWith(fetch(request).catch(async () => await caches.match(offlinePage, { cacheName: offlineCache }) || Response.error()));
  }
});
