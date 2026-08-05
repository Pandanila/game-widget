(() => {
  const currentScript = document.currentScript;

  if (!currentScript) {
    console.error("[GameWidget] Не удалось определить подключающий script.");
    return;
  }

  const widgetOrigin = new URL(currentScript.src).origin;
  const gamePath = currentScript.dataset.gamePath || "/game.html";
  const autoOpen = currentScript.dataset.autoOpen !== "false";
  const delay = Number(currentScript.dataset.delay || 2500);
  const repeatHours = Number(currentScript.dataset.repeatHours || 24);
  const storageKey = "demo_game_widget_last_shown";

  let overlay = null;

  function emit(name, payload = {}) {
    window.dispatchEvent(
      new CustomEvent("gamewidget:event", {
        detail: { name, payload }
      })
    );
  }

  function getGameUrl() {
    const url = new URL(gamePath, widgetOrigin);
    url.searchParams.set("parent_origin", window.location.origin);
    return url.href;
  }

  function close() {
    if (!overlay) return;

    overlay.remove();
    overlay = null;
    document.documentElement.style.overflow = "";
    emit("widget_closed");
  }

  function open() {
    if (overlay) return;

    overlay = document.createElement("div");
    overlay.id = "demo-game-widget-overlay";
    overlay.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:2147483647",
      "display:grid",
      "place-items:center",
      "padding:16px",
      "background:rgba(0,0,0,.62)",
      "backdrop-filter:blur(5px)"
    ].join(";");

    const modal = document.createElement("div");
    modal.style.cssText = [
      "position:relative",
      "width:min(560px,96vw)",
      "height:min(760px,92vh)",
      "overflow:hidden",
      "border-radius:28px",
      "background:#fff",
      "box-shadow:0 30px 100px rgba(0,0,0,.35)"
    ].join(";");

    const iframe = document.createElement("iframe");
    iframe.src = getGameUrl();
    iframe.title = "Тестовая игровая механика";
    iframe.allow = "clipboard-write";
    iframe.style.cssText =
      "width:100%;height:100%;border:0;display:block;background:#f7f4ef;";

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Закрыть");
    closeButton.textContent = "×";
    closeButton.style.cssText = [
      "position:absolute",
      "top:12px",
      "right:12px",
      "z-index:2",
      "width:40px",
      "height:40px",
      "border:0",
      "border-radius:50%",
      "background:rgba(255,255,255,.92)",
      "font:26px/1 Arial,sans-serif",
      "cursor:pointer",
      "box-shadow:0 8px 24px rgba(0,0,0,.12)"
    ].join(";");

    closeButton.addEventListener("click", close);

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });

    modal.append(iframe, closeButton);
    overlay.append(modal);
    document.body.append(overlay);

    document.documentElement.style.overflow = "hidden";
    localStorage.setItem(storageKey, Date.now().toString());

    emit("widget_shown", {
      widgetOrigin,
      gameUrl: iframe.src
    });
  }

  function reset() {
    localStorage.removeItem(storageKey);
    close();
  }

  function canAutoOpen() {
    const lastShown = Number(localStorage.getItem(storageKey) || 0);
    if (!lastShown) return true;

    const repeatAfterMs = repeatHours * 60 * 60 * 1000;
    return Date.now() - lastShown >= repeatAfterMs;
  }

  window.addEventListener("message", (event) => {
    if (event.origin !== widgetOrigin) return;
    if (event.data?.source !== "demo-game") return;

    emit(event.data.name, event.data.payload || {});

    if (event.data.name === "close_requested") {
      close();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  window.GameWidget = {
    open,
    close,
    reset
  };

  emit("widget_initialized", {
    widgetOrigin,
    autoOpen,
    delay,
    repeatHours
  });

  if (autoOpen && canAutoOpen()) {
    window.setTimeout(open, delay);
  }
})();
