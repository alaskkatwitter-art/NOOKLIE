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
  const title = typeof preview?.title === 'string' && preview.title ? preview.title : 'Nooklie';
  const body = typeof preview?.body === 'string' && preview.body ? preview.body : 'Você tem novidades na sua central de notificações.';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/nooklie-push-cloud.png',
    badge: '/nooklie-push-cloud.png',
    tag: typeof preview?.id === 'string' ? 'nooklie-' + preview.id : 'nooklie-inbox',
    data: { href: preview?.href || '/notificacoes' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const href = event.notification.data?.href;
  const destination = new URL(typeof href === 'string' && /^\/(?![\/\\])[^\\]*$/.test(href) ? href : '/notificacoes', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const inbox = windows.find(client => client.url === destination) || windows.find(client => new URL(client.url).origin === self.location.origin);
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
const docsPage = '/nookdocs-offline.html';
const docsScript = '/nookdocs-offline.js';
const docsStyles = '/nookdocs-offline.css';
const storyId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const docsSessionPath = '/api/nookdocs/offline-session';
const docsSessionKey = 'nookdocs-session';
const docsLocked = 'Entre na sua conta para abrir seus documentos offline.';
let sessionRevision = 0;
let authTransitions = 0;

function openOfflineDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('nooklie-offline-reading', 3);
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) {
        request.result.createObjectStore('shelf', { keyPath: 'id' });
        request.result.createObjectStore('books', { keyPath: 'id' });
      }
      if (event.oldVersion < 2) request.result.createObjectStore('documents', { keyPath: 'id' });
      request.result.createObjectStore('access');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function offlineTransaction(mode, run) {
  const database = await openOfflineDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(['shelf', 'books', 'documents', 'access'], mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      run(transaction.objectStore('shelf'), transaction.objectStore('books'), value => { result = value; }, transaction.objectStore('documents'), transaction.objectStore('access'));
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

async function clearDocsAccess() {
  await offlineTransaction('readwrite', (_shelf, _books, _done, _documents, access) => {
    access.delete(docsSessionKey);
  });
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    client.postMessage({ type: 'nookdocs-offline-lock' });
  }
}

function changeOfflineAccount(accountId) {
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

function docsSessionIsValid(session) {
  return typeof session?.accountId === 'string' && storyId.test(session.accountId) &&
    Number.isFinite(session.expiresAt) && session.expiresAt > Date.now();
}

async function activeDocsSession(revision, action) {
  let response;
  try {
    response = await fetch(docsSessionPath, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
  } catch {
    if (action !== 'list' && action !== 'read') return null;
    return offlineTransaction('readonly', (_shelf, _books, done, _documents, access) => {
      const request = access.get(docsSessionKey);
      request.onsuccess = () => done(request.result);
    });
  }
  if (revision !== sessionRevision || authTransitions) return null;
  if (response.status === 401 || response.status === 403) {
    sessionRevision++;
    await clearDocsAccess();
    return null;
  }
  if (!response.ok) return null;
  const session = await response.json();
  if (!docsSessionIsValid(session) || revision !== sessionRevision || authTransitions) return null;
  await offlineTransaction('readwrite', (_shelf, _books, _done, _documents, access) => {
    if (revision === sessionRevision && !authTransitions) access.put(session, docsSessionKey);
  });
  return session;
}

async function docsCommand({ action, id, accountId }) {
  if (!['list', 'save', 'remove', 'read'].includes(action) ||
      (action !== 'list' && (typeof id !== 'string' || !storyId.test(id)))) return { error: 'Documento inválido.' };
  if (authTransitions) return { error: docsLocked };
  const revision = sessionRevision;
  const session = await activeDocsSession(revision, action);
  if (!docsSessionIsValid(session) || revision !== sessionRevision ||
      (accountId !== undefined && accountId !== session.accountId)) return { error: docsLocked };

  let saved;
  if (action === 'save') {
    const response = await fetch('/api/nookdocs?' + new URLSearchParams({ id, offline: '1' }), {
      cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    const result = await response.json();
    if (!response.ok) return { error: result.error };
    if (result.accountId !== session.accountId || result.document?.id !== id) return { error: docsLocked };
    const cache = await caches.open(offlineCache);
    await cache.addAll([docsPage, docsScript, docsStyles]);
    saved = { ...result.document, accountId: session.accountId };
  }
  return offlineTransaction(action === 'list' || action === 'read' ? 'readonly' : 'readwrite', (_shelf, _books, done, documents) => {
    const request = documents.getAll();
    request.onsuccess = () => {
      if (revision !== sessionRevision || authTransitions || !docsSessionIsValid(session)) return done({ error: docsLocked });
      const entries = request.result.filter(entry => entry.accountId === session.accountId);
      const copy = entries.find(entry => entry.id === id);
      if (action === 'read') return done({ document: copy });
      if (saved) {
        if (!copy && entries.length >= offlineLimit) {
          return done({ error: 'Você chegou a 50 documentos offline. Remova uma cópia para salvar outra.' });
        }
        documents.put(saved);
      }
      if (action === 'remove' && copy) documents.delete(id);
      const result = saved || action === 'remove' ? entries.filter(entry => entry.id !== id) : entries;
      if (saved) result.push(saved);
      done({ entries: result.map(({ id, title, updated_at }) => ({ id, title, updated_at })) });
    };
  });
}

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  const docs = event.data?.type === 'nookdocs-offline';
  if (!port || (!docs && event.data?.type !== 'nooklie-offline')) return;
  event.waitUntil((async () => {
    try {
      port.postMessage(await (docs ? docsCommand(event.data) : offlineCommand(event.data)));
    } catch (error) {
      port.postMessage({ error: error?.name === 'QuotaExceededError'
        ? 'Libere espaço no dispositivo para guardar uma cópia.'
        : 'Não foi possível concluir. Verifique a conexão e tente novamente.' });
    }
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin) return;

  const authPost = request.method === 'POST' &&
    ['/api/auth/login', '/api/auth/logout', '/api/auth/signup', '/api/auth/recover'].includes(pathname);
  const accountChange = request.method === 'DELETE' && pathname === '/api/auth/account' ||
    request.method === 'PATCH' && pathname === '/api/auth/account/password';
  if (authPost || accountChange) {
    authTransitions++;
    sessionRevision++;
    event.respondWith((async () => {
      try {
        await clearDocsAccess().catch(() => {});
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
      } finally {
        authTransitions--;
        sessionRevision++;
      }
    })());
    return;
  }

  if (request.method !== 'GET') return;
  if ([offlinePage, offlineScript, docsPage, docsScript, docsStyles].includes(pathname)) {
    event.respondWith(fetch(request).catch(async () => await caches.match(pathname, { cacheName: offlineCache }) || Response.error()));
  } else if (request.mode === 'navigate' && /^\/nookdocs\/?$/.test(pathname)) {
    event.respondWith(fetch(request).catch(async () => await caches.match(docsPage, { cacheName: offlineCache }) || Response.error()));
  } else if (request.mode === 'navigate' && (pathname === '/' || /^\/biblioteca\/?$/.test(pathname))) {
    event.respondWith(fetch(request).catch(async () => await caches.match(offlinePage, { cacheName: offlineCache }) || Response.error()));
  }
});
