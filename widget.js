(() => {
  "use strict";

  const currentScript = document.currentScript;

  if (!currentScript) {
    console.error("[GameWidget] Не удалось определить подключающий скрипт.");
    return;
  }

  const widgetBaseUrl = new URL("./", currentScript.src);
  const widgetOrigin = widgetBaseUrl.origin;
  const configUrl = new URL("config.json", widgetBaseUrl);

  let config = null;
  let overlay = null;
  let gameFrame = null;
  let previousPageOverflow = "";

  function emit(name, payload = {}) {
    window.dispatchEvent(
      new CustomEvent("gamewidget:event", {
        detail: {
          name,
          payload
        }
      })
    );

    console.log(`[GameWidget] ${name}`, payload);
  }

  function getStorageKey() {
    const campaignId = config?.campaignId || "default";

    return `gamewidget_last_shown_${campaignId}`;
  }

  function canShow() {
    const repeatHours = Number(config?.repeatHours || 0);

    if (repeatHours <= 0) {
      return true;
    }

    const lastShown = Number(
      localStorage.getItem(getStorageKey()) || 0
    );

    if (!lastShown) {
      return true;
    }

    const repeatAfterMilliseconds =
      repeatHours * 60 * 60 * 1000;

    return Date.now() - lastShown >= repeatAfterMilliseconds;
  }

  function rememberShow() {
    localStorage.setItem(
      getStorageKey(),
      Date.now().toString()
    );
  }

  function getGameUrl() {
    const gamePath = config?.gamePath || "game.html";
    const gameUrl = new URL(gamePath, widgetBaseUrl);

    gameUrl.searchParams.set(
      "parent_origin",
      window.location.origin
    );

    gameUrl.searchParams.set(
      "campaign_id",
      config?.campaignId || "default"
    );

    return gameUrl.href;
  }

  function closeWidget() {
    if (!overlay) {
      return;
    }

    overlay.remove();

    overlay = null;
    gameFrame = null;

    document.documentElement.style.overflow =
      previousPageOverflow;

    emit("widget_closed");
  }

  function openWidget(options = {}) {
    const force = options.force === true;

    if (!config?.enabled) {
      emit("widget_suppressed", {
        reason: "campaign_disabled"
      });

      return;
    }

    if (overlay) {
      return;
    }

    if (!force && !canShow()) {
      emit("widget_suppressed", {
        reason: "frequency_limit"
      });

      return;
    }

    overlay = document.createElement("div");
    overlay.id = "gamewidget-overlay";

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
      "background:#ffffff",
      "box-shadow:0 30px 100px rgba(0,0,0,.35)"
    ].join(";");

    gameFrame = document.createElement("iframe");
    gameFrame.src = getGameUrl();
    gameFrame.title = "Игровая механика";
    gameFrame.allow = "clipboard-write";

    gameFrame.style.cssText = [
      "display:block",
      "width:100%",
      "height:100%",
      "border:0",
      "background:#f7f4ef"
    ].join(";");

    const closeButton = document.createElement("button");

    closeButton.type = "button";
    closeButton.textContent = "×";
    closeButton.setAttribute(
      "aria-label",
      "Закрыть игровое окно"
    );

    closeButton.style.cssText = [
      "position:absolute",
      "top:12px",
      "right:12px",
      "z-index:2",
      "display:grid",
      "place-items:center",
      "width:40px",
      "height:40px",
      "padding:0",
      "border:0",
      "border-radius:50%",
      "background:rgba(255,255,255,.92)",
      "color:#171717",
      "font:26px/1 Arial,sans-serif",
      "cursor:pointer",
      "box-shadow:0 8px 24px rgba(0,0,0,.12)"
    ].join(";");

    closeButton.addEventListener(
      "click",
      closeWidget
    );

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeWidget();
      }
    });

    modal.append(
      gameFrame,
      closeButton
    );

    overlay.append(modal);
    document.body.append(overlay);

    previousPageOverflow =
      document.documentElement.style.overflow;

    document.documentElement.style.overflow = "hidden";

    rememberShow();

    emit("widget_shown", {
      campaignId: config.campaignId,
      gameUrl: gameFrame.src
    });
  }

  function resetWidget() {
    localStorage.removeItem(getStorageKey());
    closeWidget();

    emit("widget_reset");
  }

  function installClickTrigger(trigger) {
    const selector = trigger.selector;

    if (
      typeof selector !== "string" ||
      !selector.trim()
    ) {
      throw new Error(
        "Для click-триггера не указан selector."
      );
    }

    document.addEventListener(
      "click",
      (event) => {
        if (!(event.target instanceof Element)) {
          return;
        }

        let matchedElement = null;

        try {
          matchedElement =
            event.target.closest(selector);
        } catch (error) {
          console.error(
            "[GameWidget] Некорректный CSS-селектор:",
            selector,
            error
          );

          return;
        }

        if (!matchedElement) {
          return;
        }

        emit("trigger_matched", {
          type: "click",
          selector
        });

        openWidget();
      },
      true
    );
  }

  function installTimerTrigger(trigger) {
    const delayMs = Math.max(
      0,
      Number(trigger.delayMs || 0)
    );

    window.setTimeout(() => {
      emit("trigger_matched", {
        type: "timer",
        delayMs
      });

      openWidget();
    }, delayMs);
  }

  function installScrollTrigger(trigger) {
    const targetPercent = Math.min(
      100,
      Math.max(0, Number(trigger.percent || 50))
    );

    let triggered = false;

    function checkScroll() {
      if (triggered) {
        return;
      }

      const scrollableHeight =
        document.documentElement.scrollHeight -
        window.innerHeight;

      if (scrollableHeight <= 0) {
        return;
      }

      const currentPercent =
        (window.scrollY / scrollableHeight) * 100;

      if (currentPercent < targetPercent) {
        return;
      }

      triggered = true;

      window.removeEventListener(
        "scroll",
        checkScroll
      );

      emit("trigger_matched", {
        type: "scroll",
        percent: targetPercent
      });

      openWidget();
    }

    window.addEventListener(
      "scroll",
      checkScroll,
      {
        passive: true
      }
    );

    checkScroll();
  }

  function installTrigger() {
    const trigger = config?.trigger;

    if (!trigger?.type) {
      throw new Error(
        "В config.json не указан trigger.type."
      );
    }

    switch (trigger.type) {
      case "click":
        installClickTrigger(trigger);
        break;

      case "timer":
        installTimerTrigger(trigger);
        break;

      case "scroll":
        installScrollTrigger(trigger);
        break;

      default:
        throw new Error(
          `Неизвестный тип триггера: ${trigger.type}`
        );
    }
  }

  async function loadConfig() {
    const urlWithoutCache = new URL(configUrl);

    urlWithoutCache.searchParams.set(
      "v",
      Date.now().toString()
    );

    const response = await fetch(
      urlWithoutCache.href,
      {
        cache: "no-store"
      }
    );

    if (!response.ok) {
      throw new Error(
        `Не удалось загрузить config.json: ${response.status}`
      );
    }

    return response.json();
  }

  window.addEventListener(
    "message",
    (event) => {
      if (event.origin !== widgetOrigin) {
        return;
      }

      if (
        !gameFrame ||
        event.source !== gameFrame.contentWindow
      ) {
        return;
      }

      if (event.data?.source !== "demo-game") {
        return;
      }

      const eventName = event.data.name;
      const payload = event.data.payload || {};

      emit(eventName, payload);

      if (eventName === "close_requested") {
        closeWidget();
      }
    }
  );

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        closeWidget();
      }
    }
  );

  window.GameWidget = {
    open: (options) => openWidget(options),
    close: closeWidget,
    reset: resetWidget,
    getConfig: () => config
  };

  async function initialize() {
    try {
      config = await loadConfig();

      emit("widget_initialized", {
        campaignId: config.campaignId,
        enabled: config.enabled,
        trigger: config.trigger
      });

      if (!config.enabled) {
        emit("widget_disabled");

        return;
      }

      installTrigger();
    } catch (error) {
      console.error(
        "[GameWidget] Ошибка инициализации:",
        error
      );

      emit("widget_error", {
        message:
          error instanceof Error
            ? error.message
            : String(error)
      });
    }
  }

  initialize();
})();
