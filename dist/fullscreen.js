(() => {
  function initialize() {
    const button = document.getElementById("fullscreen");
    const stage =
      document.getElementById("stage") ||
      document.querySelector("section.game");
    const canvas = stage?.querySelector("canvas");
    if (!button || !stage || !canvas || button.dataset.fullscreenReady) return;
    button.dataset.fullscreenReady = "true";
    const originalRatio =
      Number(canvas.getAttribute("width")) /
      Number(canvas.getAttribute("height"));
    const ratio =
      Number.isFinite(originalRatio) && originalRatio > 0 ? originalRatio : 1.5;
    stage.dataset.arcadeFullscreen = "";
    const exit = document.createElement("button");
    exit.className = "arcade-exit-fullscreen";
    exit.type = "button";
    exit.textContent = "Exit full screen ⛶";
    exit.setAttribute("aria-label", "Exit full screen");
    exit.hidden = true;
    stage.append(exit);
    const touch = document.querySelector(".touch-controls, .touch");
    const touchParent = touch?.parentNode,
      touchNext = touch?.nextSibling;
    let expanded = false,
      requesting = false,
      nativeOwned = false;
    const fullscreenElement = () =>
      document.fullscreenElement || document.webkitFullscreenElement;
    function resize() {
      if (!expanded) return;
      let reserved = 0;
      for (const item of stage.querySelectorAll(
        ".toolbar, .instruments, .touch, .touch-controls",
      ))
        reserved += item.getBoundingClientRect().height + 12;
      stage.style.setProperty(
        "--arcade-canvas-width",
        `${Math.max(1, Math.min(window.innerWidth, (window.innerHeight - reserved) * ratio))}px`,
      );
      stage.style.setProperty("--arcade-aspect", String(ratio));
    }
    function sync() {
      stage.classList.toggle("arcade-is-fullscreen", expanded);
      document.body.classList.toggle("arcade-fullscreen-open", expanded);
      exit.hidden = !expanded;
      button.textContent = expanded ? "Exit full screen" : "Full screen";
      button.setAttribute("aria-label", button.textContent);
      button.setAttribute("aria-pressed", String(expanded));
      if (
        expanded &&
        touch &&
        matchMedia("(pointer: coarse)").matches &&
        touch.parentNode !== stage
      )
        stage.append(touch);
      if (!expanded && touch && touch.parentNode === stage)
        touchParent.insertBefore(touch, touchNext);
      resize();
    }
    async function leave() {
      expanded = false;
      sync();
      if (nativeOwned && fullscreenElement()) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else await document.webkitExitFullscreen?.();
        } catch {}
      }
      nativeOwned = false;
      canvas.focus({ preventScroll: true });
    }
    async function toggle() {
      if (expanded) {
        await leave();
        return;
      }
      // Expand immediately, even when the browser declines native fullscreen.
      expanded = true;
      sync();
      requesting = true;
      try {
        // Fullscreen the document; the shared layout positions only the selected
        // game over it. This avoids conflicting per-game :fullscreen styles.
        const root = document.documentElement;
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen)
          await root.webkitRequestFullscreen();
        nativeOwned = !!fullscreenElement();
      } catch {
        nativeOwned = false;
      } finally {
        requesting = false;
        resize();
        canvas.focus({ preventScroll: true });
      }
    }
    function nativeChanged() {
      if (fullscreenElement()) nativeOwned = expanded;
      else if (nativeOwned && !requesting) {
        nativeOwned = false;
        expanded = false;
        sync();
      }
      resize();
    }
    button.addEventListener("click", toggle);
    exit.addEventListener("click", leave);
    document.addEventListener("fullscreenchange", nativeChanged);
    document.addEventListener("webkitfullscreenchange", nativeChanged);
    window.addEventListener("resize", resize);
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.code === "Escape" && expanded && !fullscreenElement()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          leave();
        }
      },
      true,
    );
    sync();
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
