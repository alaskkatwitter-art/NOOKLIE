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
