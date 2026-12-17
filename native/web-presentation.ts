const mobileStyles = `
body .site-shell, body .site-navigation, body .nook-nav-reveal { display: none !important }
html[data-nooklie-app] { --site-shell-height: 0px !important }
html[data-nooklie-app] body { padding-bottom: 0 !important }
html[data-nooklie-app="feed"] .editorial-feed-title { padding: 4px 0; min-height: auto; border: 0; background: none; box-shadow: none }
html[data-nooklie-app="feed"] .editorial-feed-title h1 { color: var(--ui-text); font-size: 1.9rem }
html[data-nooklie-app="feed"] .editorial-feed-title > svg,
html[data-nooklie-app="feed"] .editorial-feed-title .editorial-action,
html[data-nooklie-app="feed"] .feed-story:has(.feed-story-create),
html[data-nooklie-app="feed"] .feed-timeline-tabs > a[href="/explorar"],
html[data-nooklie-app="feed"] .feed-timeline-tabs > a[href*="clube="] { display: none !important }
html[data-nooklie-app="feed"] .editorial-feed-shortcuts { gap: 8px; margin-top: 8px }
html[data-nooklie-app="feed"] .nooklie-app-feed-search {
  display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 8px 12px; margin-top: 10px;
  border: 1px solid var(--ui-border); border-radius: 14px; background: var(--ui-surface); color: var(--ui-muted)
}
html[data-nooklie-app="feed"] .nooklie-app-feed-search svg { width: 19px; color: var(--ui-accent) }
html[data-nooklie-app="feed"] .feed-author-line a[aria-label="Abrir publicação"] { pointer-events: none; cursor: default }
html[data-nooklie-app="feed"] .editorial-shortcuts > * { min-height: 42px; padding-block: 8px }
html[data-nooklie-app="feed"] .feed-story-strip { margin-bottom: 8px; padding-block: 8px }
html[data-nooklie-app="feed"] .feed-timeline-tabs {
  display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 4px; align-items: stretch;
  padding: 4px; margin: 8px auto 12px; background: var(--ui-surface); border: 1px solid var(--ui-border); border-radius: 16px
}
html[data-nooklie-app="feed"] .feed-timeline-tabs > * {
  display: grid; place-items: center; text-align: center; padding: 8px 4px; min-height: 42px;
  border: 0; border-radius: 12px; color: var(--ui-muted)
}
html[data-nooklie-app="feed"] .feed-timeline-tabs :is([aria-pressed="true"],[data-club-selected]) {
  background: var(--ui-surface-raised); color: var(--ui-accent); box-shadow: inset 0 0 0 1px var(--ui-border)
}
html[data-nooklie-app="feed"] .feed-post { background: var(--ui-surface); border-color: var(--ui-border); border-radius: 18px; cursor: default }
html[data-nooklie-app="feed"] .feed-post-content { padding: 14px }
html[data-nooklie-app="feed"] .feed-post :is(.feed-post-body,.feed-author-line a:first-child) { color: var(--ui-text) }
html[data-nooklie-app="feed"] .feed-post :is(time,.feed-post-identity p) { color: var(--ui-muted) }
html[data-nooklie-app="feed"] .feed-post img.nook-post-image { cursor: pointer; border-radius: 12px }
html[data-nooklie-app="feed"] .feed-post-actions > button { color: var(--ui-accent) }
#nooklie-app-compose { position: fixed; z-index: 39; bottom: 16px; right: 16px; display: grid; justify-items: end; gap: 8px }
#nooklie-app-compose[hidden], #nooklie-app-compose-actions[hidden] { display: none !important }
#nooklie-app-compose-actions {
  display: grid; background: var(--ui-surface); border: 1px solid var(--ui-border); border-radius: 16px;
  padding: 5px; box-shadow: 0 10px 30px #0004
}
#nooklie-app-compose-actions button {
  text-align: left; padding: 0 14px; min-height: 44px; border-radius: 11px; color: var(--ui-text); font-weight: 700
}
#nooklie-app-compose-actions button:active { background: var(--ui-surface-raised) }
#nooklie-app-compose-toggle {
  display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%;
  background: var(--ui-accent); color: var(--ui-accent-text); box-shadow: 0 6px 22px #0004
}
#nooklie-app-compose-toggle svg { width: 24px; transition: transform .18s }
#nooklie-app-compose-toggle[aria-expanded="true"] svg { transform: rotate(45deg) }
@media (prefers-reduced-motion: reduce) { #nooklie-app-compose-toggle svg { transition: none } }
html[data-nooklie-app="chat"] :is(.chat-page,.chat-layout,.chat-sidebar,.chat-conversation) { background: var(--ui-bg); color: var(--ui-text); border-color: var(--ui-border) }
html[data-nooklie-app="chat"] .chat-page { min-height: 100dvh; padding: 0 !important }
html[data-nooklie-app="chat"] .chat-layout { display: flex; min-height: 100dvh; height: 100dvh; width: 100%; max-width: none; margin: 0; border: 0; border-radius: 0 }
html[data-nooklie-app="chat"] .chat-sidebar { width: 100%; height: 100%; min-height: 0; display: flex; flex-direction: column; border: 0 }
html[data-nooklie-app="chat"] .chat-conversation { width: 100%; height: 100%; min-height: 0 }
html[data-nooklie-app="chat"] :is(.chat-sidebar-hidden,.chat-empty-mobile) { display: none !important }
html[data-nooklie-app="chat"] .chat-list-heading { padding: 18px 18px 12px; border: 0; background: var(--ui-bg) }
html[data-nooklie-app="chat"] .chat-list-heading h1 { font-size: 1.9rem; color: var(--ui-text) }
html[data-nooklie-app="chat"] .chat-list-heading .nook-eyebrow { display: none }
html[data-nooklie-app="chat"] .chat-tabs {
  flex-shrink: 0; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 4px; padding: 4px;
  margin: 0 16px 8px; border: 1px solid var(--ui-border); border-radius: 16px; background: var(--ui-surface)
}
html[data-nooklie-app="chat"] .chat-tabs button { min-height: 42px; border-radius: 12px; color: var(--ui-muted) }
html[data-nooklie-app="chat"] .chat-tabs [aria-pressed=true] { background: var(--ui-surface-raised); color: var(--ui-accent) }
html[data-nooklie-app="chat"] .chat-thread-list { flex: 1; min-height: 0; overflow: auto; padding: 0 16px }
html[data-nooklie-app="chat"] .chat-thread { border-color: var(--ui-border); min-height: 68px; background: transparent }
html[data-nooklie-app="chat"] .chat-thread :is(p,span:not(.chat-avatar)) { color: var(--ui-text) }
html[data-nooklie-app="chat"] .chat-thread [data-nook-preview] { color: var(--ui-muted) !important; display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }
html[data-nooklie-app="chat"] .chat-thread [data-nook-original][hidden] { display: none !important }
html[data-nooklie-app="chat"] .chat-about { flex-shrink: 0; background: var(--ui-bg); border-color: var(--ui-border); color: var(--ui-muted) }
html[data-nooklie-app="chat"] :is(.chat-header,.chat-info-trigger,.chat-composer,.chat-bubble) {
  background: var(--ui-surface); border-color: var(--ui-border); color: var(--ui-text)
}
html[data-nooklie-app="chat"] .chat-message-row.mine .chat-bubble { background: var(--ui-surface-raised); color: var(--ui-text) }
html[data-nooklie-app="chat"] .chat-page .shell-icon { color: var(--ui-accent) }
html[data-nooklie-app="explorar"] main > header > div:first-child,
html[data-nooklie-app="explorar"] main > header nav a:not([href="/fandoms"],[href="/noticias"]),
html[data-nooklie-app="explorar"] main > footer { display: none }
html[data-nooklie-app="explorar"] main > header { position: static; background: var(--ui-bg); border-color: var(--ui-border) }
html[data-nooklie-app="explorar"] main > header > div:has(nav a[href="/fandoms"]) { display: block; border: 0 }
html[data-nooklie-app="explorar"] main > header > div:first-child:has(nav) { display: none }
html[data-nooklie-app="explorar"] main > header nav {
  width: 100%; justify-content: start; gap: 8px; min-width: 0; padding: 10px 1.25rem 0
}
html[data-nooklie-app="explorar"] main > header nav a {
  min-height: 42px; display: flex; align-items: center; border-radius: 12px;
  background: var(--ui-surface); color: var(--ui-text); border: 1px solid var(--ui-border)
}
html[data-nooklie-app="criar"] [data-writing-page] { min-height: 100dvh; background: var(--ui-bg); color: var(--ui-text) }
html[data-nooklie-app="criar"] [data-writing-page] > div { padding-block: 18px }
html[data-nooklie-app="criar"] [data-writing-page] > div > div:first-child { margin-bottom: 14px }
html[data-nooklie-app="criar"] [data-writing-page] > div > div:first-child > p:first-child { display: none }
html[data-nooklie-app="criar"] [data-writing-page] h1 { margin: 0; font-size: 1.85rem }
html[data-nooklie-app="criar"] [data-writing-page] form section {
  padding: 15px; border-radius: 17px; background: var(--ui-surface); border-color: var(--ui-border); color: var(--ui-text)
}
html[data-nooklie-app="criar"] [data-writing-page] :is(input:not([type=checkbox],[type=radio],[type=file]),select,textarea) {
  background: var(--ui-surface-raised); color: var(--ui-text); border-color: var(--ui-border)
}
html[data-nooklie-app="criar"] [data-writing-page] [class*="text-white/"] { color: var(--ui-muted) }
html[data-nooklie-app="criar"] .writing-steps { overflow-x: auto; margin-bottom: 14px; border-color: var(--ui-border) }
html[data-nooklie-app="criar"] .writing-steps [aria-current=step] { color: var(--ui-accent); border-color: var(--ui-accent) }
html[data-nooklie-app="explorar"] main section:has(> h1):has(input) {
   display: flex; flex-direction: column; gap: 10px; margin: 14px 0 16px; padding: 16px;
   border: 1px solid var(--ui-border); border-radius: 18px; background: var(--ui-surface); color: var(--ui-text)
}
html[data-nooklie-app="explorar"] main section:has(> h1):has(input) > p { display: none }
html[data-nooklie-app="explorar"] main section:has(> h1):has(input) > h1 {
  margin: 0; font-size: clamp(1.5rem,6vw,2.25rem); line-height: 1.12
}
html[data-nooklie-app="explorar"] main section:has(> h1):has(input) > div:has(input) {
  order: 1; min-height: 46px; margin: 0; padding-block: 8px; background: var(--ui-surface-raised); border-color: var(--ui-border)
}
html[data-nooklie-app="explorar"] main section:has(> h1):has(input) a { order: 2; margin: 0; min-height: 44px; align-self: start }
html[data-nooklie-app="explorar"] main input { color: var(--ui-text) }
html[data-nooklie-app="explorar"] main input::placeholder { color: var(--ui-muted) }
html[data-nooklie-app="explorar"] section[aria-labelledby="explore-featured-title"] {
  margin-bottom: 22px; border-radius: 19px; background: var(--ui-surface); border-color: var(--ui-border); color: var(--ui-text)
}
html[data-nooklie-app="explorar"] section[aria-labelledby="explore-featured-title"] button[data-cover-orientation] {
  width: clamp(100px,34vw,158px) !important; height: auto !important; aspect-ratio: 2/3;
  background: var(--ui-surface-raised); border-color: var(--ui-border); box-shadow: none
}
html[data-nooklie-app="explorar"] section[aria-labelledby="explore-featured-title"] button img { width: 100%; height: 100%; object-fit: contain }
html[data-nooklie-app="explorar"] section[aria-labelledby="explore-featured-title"] [aria-live] p:not(:first-child) { color:var(--ui-muted) }
html[data-nooklie-app="explorar"] :is(.editorial-discovery-hero,.editorial-discovery-title,.editorial-explore-hero,.editorial-featured,.editorial-highlight) {
   background: var(--ui-surface); border-color: var(--ui-border); color: var(--ui-text); box-shadow: none
}
html[data-nooklie-app="explorar"] :is(.editorial-hero,.editorial-discovery-hero,.editorial-explore-hero) { padding: 16px; border-radius: 16px }
html[data-nooklie-app="explorar"] :is(.editorial-hero,.editorial-discovery-hero,.editorial-explore-hero) input {
  background: var(--ui-surface-raised); border-color: var(--ui-border); color: var(--ui-text)
}
html[data-nooklie-app="explorar"] :is(.editorial-featured,.editorial-highlight) img { object-fit: contain }
html[data-nooklie-app] :is(.editorial-feed-shortcuts a,.editorial-shortcuts a,.editorial-action:not([data-primary])) {
  background: var(--ui-surface); color: var(--ui-text); border-color: var(--ui-border); box-shadow: none
}
html[data-nooklie-app="chat"] :is(.chat-thread,.chat-about,.chat-list-heading,.chat-conversation,.chat-layout),
html[data-nooklie-app="feed"] :is(.editorial-feed-title,.feed-post,.feed-timeline-tabs),
html[data-nooklie-app="explorar"] :is(.editorial-hero,.editorial-featured,.editorial-highlight) { background-image: none }
`;

export const webPresentation = `(() => {
  if (location.origin !== 'https://nooklie.app' || document.getElementById('nooklie-app-sheet')) return true;
  const sheet = document.createElement('style');
  sheet.id = 'nooklie-app-sheet';
  sheet.textContent = ${JSON.stringify(mobileStyles)};
  if (!document.head || !document.body) return true;
  document.head.append(sheet);
  const send = (type, payload) => window.ReactNativeWebView?.postMessage(JSON.stringify({ type, ...payload }));
  const root = document.documentElement;
  let previousPalette = '';
  let paletteKey = '';
  const paint = document.createElement('canvas').getContext('2d');
  let previousLocation = '';
  let frame = 0;
  let clubRail;
  let feedSearch;
  let chatPreviews = new Map();
  let chatLoading = false;
  let chatRefreshAt = 0;
  let chatViewer;
  let chatActive = false;

  function button(text, action) {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = text;
    node.addEventListener('click', action);
    return node;
  }
  function compose(enabled) {
    let menu = document.getElementById('nooklie-app-compose');
    if (!menu && enabled) {
      menu = document.createElement('div');
      menu.id = 'nooklie-app-compose';
      const actions = document.createElement('div');
      actions.id = 'nooklie-app-compose-actions';
      actions.hidden = true;
      const toggle = button('', () => setOpen(actions.hidden));
      function setOpen(open) {
        actions.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
      }
      toggle.id = 'nooklie-app-compose-toggle';
      toggle.setAttribute('aria-label', 'Criar conteúdo');
      toggle.setAttribute('aria-controls', actions.id);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
      actions.append(
        button('Criar post', () => { setOpen(false); document.querySelector('.editorial-feed-title .editorial-action[data-primary]')?.click(); }),
        button('Publicar story', () => { setOpen(false); document.querySelector('.feed-story:has(.feed-story-create)')?.click(); })
      );
      document.addEventListener('pointerdown', event => {
        if (!actions.hidden && !menu.contains(event.target)) setOpen(false);
      });
      menu.append(actions, toggle);
      document.body.append(menu);
    }
    if (menu) {
      const hidden = !enabled || !!document.querySelector('dialog[open]');
      if (menu.hidden !== hidden) menu.hidden = hidden;
    }
  }
  function feedControls() {
    const header = document.querySelector('.editorial-feed-title');
    if (header && !document.querySelector('a[href="/feed?buscar=1"]:not(.site-shell *)') && !feedSearch?.isConnected) {
      feedSearch = document.createElement('a');
      feedSearch.href = '/feed?buscar=1';
      feedSearch.className = 'nooklie-app-feed-search';
      feedSearch.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg>Buscar no feed';
      header.after(feedSearch);
    }
    for (const photo of document.querySelectorAll('article.feed-post img.nook-post-image:not([data-nook-image])')) {
      photo.setAttribute('data-nook-image','');
      photo.setAttribute('role','button');
      photo.setAttribute('tabindex','0');
      photo.setAttribute('aria-label','Abrir imagem da publicação');
    }
    for (const time of document.querySelectorAll('.feed-author-line a[aria-label="Abrir publicação"]:not([tabindex])')) {
      time.setAttribute('tabindex','-1');
      time.setAttribute('aria-hidden','true');
    }
  }
  function pinnedClubs(tabs) {
    if (!tabs) {
      if (clubRail?.isConnected) clubRail.remove();
      return;
    }
    const active = new URLSearchParams(location.search).get('clube');
    const clubTab = tabs.querySelector('a[href="/clubes"]');
    if (clubTab) {
      if (clubTab.hasAttribute('data-club-selected') !== Boolean(active)) clubTab.toggleAttribute('data-club-selected', !!active);
      if (clubTab.getAttribute('aria-label') !== 'Clubes de leitura') clubTab.setAttribute('aria-label', 'Clubes de leitura');
    }
    const links = Array.from(tabs.querySelectorAll('a[href*="clube="]'));
    if (!links.length) {
      if (clubRail?.isConnected) clubRail.remove();
      return;
    }
    const signature = JSON.stringify(links.map(link => [link.href,link.textContent,link.getAttribute('aria-current')]));
    if (clubRail?.isConnected && clubRail.dataset.signature === signature) return;
    clubRail?.remove();
    clubRail = document.createElement('nav');
    clubRail.className = 'nooklie-app-pins';
    clubRail.setAttribute('aria-label','Clubes fixados');
    clubRail.dataset.signature = signature;
    Object.assign(clubRail.style, {display:'flex',gap:'8px',overflowX:'auto',padding:'0 0 10px'});
    for (const source of links) {
      const link = source.cloneNode(true);
      Object.assign(link.style,{flexShrink:'0',padding:'8px 12px',borderRadius:'12px',border:'1px solid var(--ui-border)',
        background:source.hasAttribute('aria-current')?'var(--ui-surface-raised)':'var(--ui-surface)',color:'var(--ui-accent)'});
      clubRail.append(link);
    }
    tabs.after(clubRail);
  }
  async function refreshInbox() {
    if (chatLoading || !chatActive || Date.now() < chatRefreshAt) return;
    chatLoading = true;
    chatRefreshAt = Date.now() + 15000;
    try {
      const response = await fetch('/api/chat?previews=1', { cache:'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      chatViewer = data.me;
      chatPreviews = new Map((data.threads || []).filter(thread => thread.last_message).map(thread => [thread.id,thread.last_message]));
      if (!data.threads?.some(thread => Object.hasOwn(thread,'last_message'))) {
        const notice = await fetch('/api/notifications?device=1', {cache:'no-store'});
        if (notice.ok) for (const item of (await notice.json()).items || []) {
          if (item.section !== 'messages' || !item.href?.startsWith('/chat?')) continue;
          const id = new URL(item.href,location.origin).searchParams.get('thread');
          if (id && !chatPreviews.has(id)) chatPreviews.set(id,{text:item.body});
        }
      }
    } catch {
      // Preserve the inbox's own connection and error state.
    } finally {
      chatLoading = false;
      if (chatActive) updateChat();
    }
  }
  function updateChat() {
    for (const thread of document.querySelectorAll('.chat-thread[href^="/chat?"]')) {
      const data = chatPreviews.get(new URL(thread.href).searchParams.get('thread'));
      const identity = thread.querySelector('div.min-w-0') || thread.querySelector('p')?.parentElement;
      if (!identity) continue;
      const original = Array.from(identity.children).find(child => child.tagName === 'SPAN' && !child.hasAttribute('data-nook-preview'));
      let preview = identity.querySelector('[data-nook-preview]');
      if (original) {
        if (!original.hasAttribute('data-nook-original')) original.setAttribute('data-nook-original','');
        if (original.hidden !== Boolean(data?.text)) original.hidden = Boolean(data?.text);
      }
      if (!data?.text) { preview?.remove(); continue; }
      if (!preview) {
        preview = document.createElement('span');
        preview.setAttribute('data-nook-preview','');
        identity.append(preview);
      }
      const line = (data.sender_id && data.sender_id === chatViewer ? 'Você: ' : '') + data.text;
      if (preview.textContent !== line) preview.textContent = line;
    }
  }
  function update() {
    frame = 0;
    const route = location.pathname.split('/')[1] || 'inicio';
    if (root.dataset.nooklieApp !== route) root.dataset.nooklieApp = route;
    if (previousLocation !== location.pathname + location.search) {
      previousLocation = location.pathname + location.search;
      send('path', { path: previousLocation });
    }
    const theme = (root.dataset.uiTheme || '') + '/' + (root.dataset.uiPreset || '');
    if (paint && paletteKey !== theme) {
      paletteKey = theme;
      const style = getComputedStyle(root);
      const palette = {};
      for (const [key, css] of Object.entries({bg:'bg',surface:'surface',fg:'text',muted:'muted',border:'border',accent:'accent',onAccent:'accent-text'})) {
        const color = style.getPropertyValue('--ui-' + css).trim();
        if (!color) continue;
        paint.fillStyle = '#000000';
        paint.fillStyle = color;
        palette[key] = paint.fillStyle;
      }
      palette.dark = root.dataset.uiTheme !== 'light';
      const signature = JSON.stringify(palette);
      if (previousPalette !== signature) {
        previousPalette = signature;
        send('theme', {palette});
      }
    }
    const feed = route === 'feed';
    if (feed) feedControls();
    compose(feed && !!document.querySelector('.editorial-feed-title .editorial-action[data-primary]'));
    pinnedClubs(feed ? document.querySelector('.feed-timeline-tabs') : null);
    const inbox = route === 'chat' && !new URLSearchParams(location.search).has('thread');
    if (inbox && !chatActive) chatRefreshAt = 0;
    chatActive = inbox;
    if (inbox) { updateChat(); void refreshInbox(); }
  }
  document.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLImageElement && event.target.hasAttribute('data-nook-image')) {
      event.preventDefault();
      event.target.click();
    }
  });
  document.addEventListener('click', event => {
    if (location.pathname !== '/feed' || !(event.target instanceof Element)) return;
    const image = event.target.closest('article.feed-post img.nook-post-image');
    if (image instanceof HTMLImageElement) {
      const article = image.closest('article');
      const anchor = article?.querySelector('a[href^="/feed?post="]');
      const id = anchor ? new URL(anchor.href).searchParams.get('post') : new URLSearchParams(location.search).get('post');
      const url = new URL(image.currentSrc || image.src, location.origin);
      if (url.origin !== location.origin || url.pathname !== '/api/content-media' || url.searchParams.get('bucket') !== 'nook-media') return;
      url.searchParams.delete('variant');
      const number = Array.from(article?.querySelectorAll('img.nook-post-image') || []).indexOf(image) + 1;
      event.preventDefault();
      event.stopPropagation();
      send('image', { id, url:url.href, number });
      return;
    }
    if (event.target.closest('.feed-author-line a[aria-label="Abrir publicação"]')) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const article = event.target.closest('article.feed-post');
    if (article && !event.target.closest('a,button,input,textarea,dialog,video,audio,details,label,.feed-comments,.feed-quote')) {
      event.stopPropagation();
    }
  }, true);
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  const observer = new MutationObserver(schedule);
  observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-ui-theme','data-ui-preset','open','aria-current','aria-pressed']});
  window.addEventListener('popstate',schedule);
  window.addEventListener('focus',() => { chatRefreshAt = 0; schedule(); });
  const refreshTimer = setInterval(() => { if (document.visibilityState === 'visible' && chatActive) void refreshInbox(); }, 15000);
  window.addEventListener('pagehide', event => { if (!event.persisted) { clearInterval(refreshTimer); observer.disconnect(); } });
  schedule();
  return true;
})(); true;`;
