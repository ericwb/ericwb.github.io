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
    // A game can ask for an immersive full screen (data-arcade-immersive on
    // its stage): no buttons over it and no space kept for them, so the game
    // fills the screen. Its keys (Esc to leave, and its own) still work.
    const immersive = stage.dataset.arcadeImmersive !== undefined;
    const tools = button.closest(".arcade-game-tools");
    const toolsParent = tools.parentNode,
      toolsNext = tools.nextSibling;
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
      const toolsHeight = immersive
        ? 0
        : tools.getBoundingClientRect().height + 16;
      stage.style.setProperty("--arcade-tools-height", `${toolsHeight}px`);
      let reserved = toolsHeight;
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
    // Outside full screen, size the stage so the whole game fits the window:
    // narrower on short screens (laptops, phones in landscape), wider than the
    // page column on large monitors. The stage keeps its own aspect ratio.
    let fitFrame = 0;
    function fit() {
      fitFrame = 0;
      stage.classList.remove("arcade-fit");
      if (expanded) return;
      const parent = stage.parentElement;
      const parentStyle = getComputedStyle(parent);
      const parentWidth =
        parent.clientWidth -
        parseFloat(parentStyle.paddingLeft) -
        parseFloat(parentStyle.paddingRight);
      const viewWidth = document.documentElement.clientWidth;
      const viewHeight = window.innerHeight;
      const gutter = viewWidth < 700 ? 10 : 24;
      const maxWidth = Math.max(parentWidth, viewWidth - gutter * 2);
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height || !parentWidth) return;
      const ratio = box.width / box.height;
      // Everything stacked with the canvas inside the stage (instrument bars,
      // borders); overlays and absolutely positioned layers do not count.
      let extra = stage.offsetHeight - stage.clientHeight;
      for (const child of stage.children) {
        if (child === canvas || child === tools) continue;
        const style = getComputedStyle(child);
        if (style.display === "none" || /absolute|fixed/.test(style.position))
          continue;
        if (/overlay|menu|panel/.test(child.className)) continue;
        extra += child.getBoundingClientRect().height;
      }
      // Touch controls under the stage must stay on screen with it.
      if (touch && touch.parentNode !== stage && touch.offsetHeight)
        extra += Math.min(
          touch.getBoundingClientRect().height + 12,
          viewHeight * 0.4,
        );
      const top = stage.getBoundingClientRect().top + window.scrollY;
      // On short screens, let the page scroll its heading away; otherwise keep
      // the game below the heading so it is fully visible on arrival.
      const above = viewHeight < 560 ? 0 : Math.min(top, viewHeight * 0.35);
      const height = viewHeight - above - 12 - extra;
      const width = Math.round(
        Math.max(280, Math.min(maxWidth, height * ratio)),
      );
      if (Math.abs(width - parentWidth) < 2) return;
      stage.style.setProperty("--arcade-fit-width", `${width}px`);
      stage.classList.add("arcade-fit");
    }
    function scheduleFit() {
      if (!fitFrame && typeof requestAnimationFrame === "function")
        fitFrame = requestAnimationFrame(fit);
    }
    function sync() {
      stage.classList.toggle("arcade-is-fullscreen", expanded);
      document.body.classList.toggle("arcade-fullscreen-open", expanded);
      if (expanded && !immersive && tools.parentNode !== stage)
        stage.append(tools);
      if (!expanded && tools.parentNode === stage)
        toolsParent.insertBefore(tools, toolsNext);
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
      scheduleFit();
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
    document.addEventListener("fullscreenchange", nativeChanged);
    document.addEventListener("webkitfullscreenchange", nativeChanged);
    window.addEventListener("resize", resize);
    window.addEventListener("resize", scheduleFit);
    window.addEventListener("load", scheduleFit);
    // Menus opening, fonts loading and touch controls appearing all move the
    // stage; refit when the page column or the stage contents change size.
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(scheduleFit);
      observer.observe(stage.parentElement);
      if (touch) observer.observe(touch);
    }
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
