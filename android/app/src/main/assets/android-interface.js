(() => {
  if (window !== window.top || location.origin !== "https://nooklie.app" ||
      window.nooklieAndroidInterface) return;
  window.nooklieAndroidInterface = true;

  let root;
  const dockSelector = ".site-navigation";
  const drawerSelector = ".site-drawer";
  const fullscreen = ".nookdocs-writing, .nookdocs-studio, .profile-editor-page";
  const backPattern = /^\s*[←‹]?\s*Voltar(?:\s+(?:ao|aos|à|às|para)\s+.+)?\s*$/i;
  const backIcon = ".lucide-arrow-left, .lucide-arrow-left-from-line";
  const existingBack = "a, button";
  const openMenu = 'button[aria-label="Abrir menu de navegação"]';
  const interactive = "input, textarea, select, [contenteditable], video, .chat-bubble, [data-no-swipe]";
  const hideDockDistance = 54;
  let path = location.pathname;
  let dock;
  let handle;
  let gesture;
  let lastScroll = window.scrollY;
  let downward = 0;
  let keepDockUntil = 0;
  let pendingRefresh = false;
  const changedBackScopes = new Set();

  const labelOf = node => (node.getAttribute("aria-label") || node.textContent).trim();
  const isMobile = () => window.matchMedia("(max-width: 960px)").matches;
  const showing = node => Boolean(node && node.getClientRects().length);
  const canUseDock = () => Boolean(isMobile() && showing(dock) && !document.querySelector(fullscreen));

  function showDock(visible) {
    root.toggleAttribute("data-android-dock-hidden", !visible);
    if (dock) {
      dock.inert = !visible;
      if (visible) dock.removeAttribute("aria-hidden");
      else dock.setAttribute("aria-hidden", "true");
    }
    if (handle) handle.hidden = visible;
    downward = 0;
  }

  function revealDock() {
    if (!canUseDock()) return;
    const moveFocus = document.activeElement === handle;
    keepDockUntil = performance.now() + 500;
    showDock(true);
    if (moveFocus) (dock.querySelector('[aria-current="page"]') || dock.querySelector("a"))?.focus();
  }

  function prepareHandle() {
    if (!handle) {
      handle = document.createElement("button");
      handle.type = "button";
      handle.className = "android-dock-handle";
      handle.setAttribute("aria-label", "Mostrar navegação");
      handle.addEventListener("click", revealDock);
      handle.hidden = true;
      document.body.append(handle);
    }
    const next = document.querySelector(dockSelector);
    if (dock !== next) {
      dock = next;
      showDock(true);
    }
    if (!canUseDock()) showDock(true);
  }

  function decorateBack(scope) {
    const candidates = scope.matches?.(existingBack) ? [scope] : scope.querySelectorAll(existingBack);
    for (const item of candidates) {
      if (item.hasAttribute("data-android-back")) continue;
      const label = labelOf(item);
      if (!backPattern.test(label)) continue;
      if (item.tagName === "BUTTON" && !item.hasAttribute("aria-label") &&
          !item.querySelector(backIcon) && !item.textContent.trim().startsWith("←")) continue;
      item.setAttribute("data-android-back", "");
      if (!item.hasAttribute("aria-label")) item.setAttribute("aria-label", label.replace(/^\s*[←‹]\s*/, ""));
    }
  }

  function addHeaderBack(main) {
    if (path !== "/notificacoes" && !/^\/historia\/[^/]+\/?$/.test(path)) return;
    if (path !== "/notificacoes" && main.querySelector("[data-android-back]")) return;
    const heading = main.querySelector("h1");
    if (!heading || heading.parentElement.querySelector(".android-header-back")) return;
    const back = document.createElement("button");
    back.type = "button";
    back.className = "android-header-back";
    back.setAttribute("data-android-back", "");
    back.setAttribute("aria-label", "Voltar");
    back.addEventListener("click", () => {
      if (window.navigation?.canGoBack ?? history.length > 1) history.back();
      else location.assign(path === "/notificacoes" ? "/inicio" : "/explorar");
    });
    heading.parentElement.classList.add("android-heading-with-back");
    heading.before(back);
  }

  function enhanceNotifications(main) {
    main.setAttribute("data-android-notifications", "");
    const header = main.querySelector("h1")?.parentElement?.parentElement;
    if (!header) return;
    const actions = [...main.querySelectorAll("button, a")].filter(item =>
      !item.closest(".android-notification-options") &&
      ["Atualizar", "Configurar alertas", "Minhas repreensões"].includes(labelOf(item)));
    const existing = header.querySelector(".android-notification-options");
    if (!actions.length) existing?.remove();
    if (actions.length && (!existing || existing.sourceControls.length !== actions.length ||
        existing.sourceControls.some((source, index) => source !== actions[index]))) {
      existing?.remove();
      const menu = document.createElement("details");
      menu.className = "android-notification-options";
      menu.sourceControls = actions;
      const summary = document.createElement("summary");
      summary.setAttribute("aria-label", "Opções de notificações");
      const list = document.createElement("div");
      list.className = "android-notification-options-panel";
      menu.append(summary, list);

      for (const action of actions) {
        action.setAttribute("data-android-notification-source", "");
        const option = document.createElement("button");
        option.type = "button";
        option.textContent = labelOf(action);
        option.addEventListener("click", () => {
          if (action.disabled || !action.isConnected) return;
          menu.open = false;
          action.click();
        });
        list.append(option);
      }
      if (window.nooklieDeviceAlerts) {
        const nativeAlerts = document.createElement("button");
        nativeAlerts.type = "button";
        nativeAlerts.textContent = "Alertas do Android";
        nativeAlerts.addEventListener("click", () => {
          menu.open = false;
          window.nooklieDeviceAlerts.postMessage("settings");
        });
        list.append(nativeAlerts);
      }
      menu.addEventListener("toggle", () => {
        if (!menu.open) return;
        [...list.children].forEach((option, index) => {
          option.disabled = Boolean(menu.sourceControls[index]?.disabled);
        });
      });
      header.classList.add("android-notification-header");
      header.append(menu);
    }

    for (const row of main.querySelectorAll("article[aria-label]")) {
      const destination = [...row.querySelectorAll("a")].find(link => link.textContent.trim() === "Ver");
      const mark = [...row.querySelectorAll("button")].find(button => button.textContent.trim() === "Marcar como lida");
      if (destination && !destination.hasAttribute("data-android-notification-open")) {
        destination.setAttribute("data-android-notification-open", "");
        destination.setAttribute("aria-label", "Abrir notificação");
      }
      if (mark && !mark.hasAttribute("data-android-notification-read")) {
        mark.setAttribute("data-android-notification-read", "");
        mark.setAttribute("aria-label", "Marcar como lida");
      }
      row.toggleAttribute("data-android-notification-tappable", Boolean(destination));
    }
  }

  function updatePage() {
    pendingRefresh = false;
    if (!document.body) return;
    root = document.documentElement;
    const changedPage = path !== location.pathname;
    if (changedPage) {
      path = location.pathname;
      lastScroll = window.scrollY;
      showDock(true);
    }
    prepareHandle();
    const main = document.querySelector("main");
    if (main) {
      if (changedPage || !main.hasAttribute("data-android-main-ready")) {
        main.setAttribute("data-android-main-ready", "");
        decorateBack(main);
        if (changedPage && !document.querySelector(fullscreen) &&
            !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          main.animate([{ opacity: 0.9 }, { opacity: 1 }], { duration: 170, easing: "ease-out" });
        }
      }
      addHeaderBack(main);
      if (path === "/notificacoes") enhanceNotifications(main);
    }
    for (const scope of changedBackScopes) if (scope.isConnected) decorateBack(scope);
    changedBackScopes.clear();
    for (const dialog of document.querySelectorAll("dialog[open]")) decorateBack(dialog);
    for (const link of document.querySelectorAll("a[href='/notificacoes']")) decorateBack(link);
  }

  function queueUpdate() {
    if (pendingRefresh) return;
    pendingRefresh = true;
    requestAnimationFrame(updatePage);
  }

  window.addEventListener("scroll", () => {
    const position = Math.max(window.scrollY, 0);
    const delta = position - lastScroll;
    lastScroll = position;
    if (performance.now() < keepDockUntil || !canUseDock() ||
        document.querySelector("dialog[open]") || dock.contains(document.activeElement)) return;
    if (delta < 0) {
      downward = 0;
      if (position < 8) showDock(true);
    } else if (delta > 0 && !root.hasAttribute("data-android-dock-hidden")) {
      downward += delta;
      if (downward > hideDockDistance) showDock(false);
    }
  }, { passive: true });

  document.addEventListener("touchstart", event => {
    gesture = null;
    if (event.touches.length !== 1 || !isMobile() || event.target.closest?.(interactive)) return;
    const point = event.touches[0];
    const drawer = document.querySelector(drawerSelector + "[open]");
    if (drawer) {
      if (!drawer.contains(event.target)) return;
      gesture = { x: point.screenX, y: point.screenY, type: "close" };
    } else if (!document.querySelector("dialog[open]")) {
      const height = window.visualViewport?.height ?? window.innerHeight;
      const lowerEdge = height - point.clientY < 58;
      if (lowerEdge && canUseDock() && root.hasAttribute("data-android-dock-hidden")) {
        gesture = { x: point.screenX, y: point.screenY, type: "reveal" };
      } else if (point.clientX <= 48 && !lowerEdge &&
          showing(document.querySelector(openMenu)) && !document.querySelector(fullscreen)) {
        gesture = { x: point.screenX, y: point.screenY, type: "open" };
      }
    }
  }, { passive: true });

  function completeGesture(point) {
    if (!gesture || !point) return false;
    const dx = point.screenX - gesture.x;
    const dy = point.screenY - gesture.y;
    if (gesture.type === "reveal") {
      if (dy > -48 || -dy < Math.abs(dx) * 1.25) return false;
      revealDock();
    } else {
      const direction = gesture.type === "open" ? 1 : -1;
      if (dx * direction < 58 || Math.abs(dx) < Math.abs(dy) * 1.35) return false;
      if (gesture.type === "open") document.querySelector(openMenu)?.click();
      else document.querySelector(drawerSelector + ' button[aria-label="Fechar menu"]')?.click();
    }
    gesture = null;
    return true;
  }

  document.addEventListener("touchmove", event => {
    if (event.touches.length !== 1) gesture = null;
    completeGesture(event.touches[0]);
  }, { passive: true });
  document.addEventListener("touchend", event => {
    completeGesture(event.changedTouches[0]);
    gesture = null;
  }, { passive: true });
  document.addEventListener("touchcancel", () => { gesture = null; }, { passive: true });

  document.addEventListener("click", event => {
    const menu = document.querySelector(".android-notification-options[open]");
    if (menu && !menu.contains(event.target)) menu.open = false;
    const row = event.target.closest?.("[data-android-notification-tappable]");
    if (row && !event.target.closest("button, a, input") && !window.getSelection()?.toString()) {
      row.querySelector("[data-android-notification-open]")?.click();
    }
  });

  window.addEventListener("popstate", queueUpdate);
  window.addEventListener("resize", queueUpdate, { passive: true });
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) changedBackScopes.add(node);
        else if (node.nodeType === Node.TEXT_NODE && record.target.matches?.(existingBack)) {
          changedBackScopes.add(record.target);
        }
      }
    }
    queueUpdate();
  }).observe(document, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["open"]
  });
  queueUpdate();
})();
