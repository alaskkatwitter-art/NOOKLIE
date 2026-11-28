self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Nooklie', {
    body: 'Você tem novidades na sua central de notificações.',
    icon: '/nooklie-icon.svg',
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
