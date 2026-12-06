(() => {
  const bridge = window.nooklieWidgets;
  if (window !== window.top || location.origin !== 'https://nooklie.app' ||
      !bridge || window.nookWidgetsAttached) return;
  window.nookWidgetsAttached = true;

  const widgetWrites = new Set([
    '/api/reading-progress',
    '/api/nookdocs',
    '/api/nookroom',
    '/api/auth/account/preferences',
    '/api/library',
    '/api/reading-lists',
  ]);
  const originalFetch = window.fetch.bind(window);
  window.fetch = function (input, options) {
    const response = originalFetch(input, options);
    try {
      const method = String(options?.method ?? input?.method ?? 'GET').toUpperCase();
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (method === 'GET' || url.origin !== location.origin) return response;
      let signal = null;
      if (url.pathname === '/api/auth/logout') signal = 'signed-out';
      else if (url.pathname === '/api/auth/login' || url.pathname === '/api/auth/signup') signal = 'session';
      else if (widgetWrites.has(url.pathname) || url.pathname.startsWith('/api/reading-lists/')) signal = 'changed';
      if (signal) void response.then(result => {
        if (result.ok) bridge.postMessage(signal);
      }, () => {}).catch(() => {});
    } catch {
      // Preserve the site's own handling of malformed requests.
    }
    return response;
  };

  let queued = false;
  const mountSettings = () => {
    if (location.pathname !== '/configuracoes' || queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const heading = document.querySelector('main h1');
      if (location.pathname !== '/configuracoes' || heading?.textContent.trim() !== 'Configurações' ||
          document.getElementById('nookwidgets-settings')) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'nookwidgets-settings';
      button.className = 'nook-choice mt-4';
      button.textContent = 'Configurar NookWidgets';
      button.addEventListener('click', () => bridge.postMessage('settings'));
      heading.parentElement.append(button);
    });
  };
  new MutationObserver(mountSettings).observe(document, { childList: true, subtree: true });
  mountSettings();
})();
