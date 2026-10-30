(() => {
  const button = document.getElementById("fullscreen");
  const stage =
    document.getElementById("stage") || document.querySelector("section.game");
  const canvas = stage?.querySelector("canvas");
  if (!button || !stage || !canvas) return;
  const ratio =
    Number(canvas.getAttribute("width")) /
    Number(canvas.getAttribute("height"));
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
  let fallback = false;
  const active = () =>
    fallback ||
    document.fullscreenElement === stage ||
    document.webkitFullscreenElement === stage;
  function sync() {
    const on = active();
    stage.classList.toggle("arcade-is-fullscreen", on);
    document.body.classList.toggle("arcade-fullscreen-open", on);
    exit.hidden = !on;
    button.textContent = on ? "Exit full screen" : "Full screen";
    button.setAttribute("aria-label", button.textContent);
    button.setAttribute("aria-pressed", String(on));
    if (
      on &&
      touch &&
      matchMedia("(pointer: coarse)").matches &&
      touch.parentNode !== stage
    )
      stage.append(touch);
    if (!on && touch && touch.parentNode === stage)
      touchParent.insertBefore(touch, touchNext);
    if (on) {
      let reserved = 0;
      for (const item of stage.querySelectorAll(
        ".toolbar, .instruments, .touch, .touch-controls",
      )) {
        reserved += item.getBoundingClientRect().height + 12;
      }
      stage.style.setProperty(
        "--arcade-canvas-width",
        `${Math.max(1, Math.min(window.innerWidth, (window.innerHeight - reserved) * ratio))}px`,
      );
      stage.style.setProperty("--arcade-aspect", String(ratio));
    }
    window.dispatchEvent(new Event("resize"));
  }
  function resize() {
    if (!active()) return;
    let reserved = 0;
    for (const item of stage.querySelectorAll(
      ".toolbar, .instruments, .touch, .touch-controls",
    ))
      reserved += item.getBoundingClientRect().height + 12;
    stage.style.setProperty(
      "--arcade-canvas-width",
      `${Math.max(1, Math.min(window.innerWidth, (window.innerHeight - reserved) * ratio))}px`,
    );
  }
  async function toggle() {
    if (active()) {
      if (fallback) {
        fallback = false;
        sync();
      } else
        try {
          await (document.exitFullscreen?.() ??
            document.webkitExitFullscreen?.());
        } catch {
          sync();
        }
    } else {
      try {
        const request =
          stage.requestFullscreen || stage.webkitRequestFullscreen;
        if (!request) throw new Error("Use expanded view");
        await request.call(stage);
        sync();
      } catch {
        fallback = true;
        sync();
      }
    }
    canvas.focus({ preventScroll: true });
  }
  button.addEventListener("click", toggle);
  exit.addEventListener("click", toggle);
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("webkitfullscreenchange", sync);
  window.addEventListener("resize", resize);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape" && fallback) {
        e.preventDefault();
        e.stopImmediatePropagation();
        fallback = false;
        sync();
        canvas.focus({ preventScroll: true });
      }
    },
    true,
  );
  button.setAttribute("aria-label", "Full screen");
  button.setAttribute("aria-pressed", "false");
})();
