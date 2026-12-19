// Full screen for the arcade's board games (Sudoku, Fox and Geese), whose
// boards are page elements rather than a canvas. Adds a "Full screen" button
// beside the header's other buttons. It puts the page in the browser's full
// screen and marks <html> with .board-fullscreen, which each game's stylesheet
// uses to drop the page width limits and grow the board to fit the screen.
// Esc (or the button) leaves full screen.
(() => {
  function initialize() {
    const bar = document.querySelector("header > div");
    if (!bar || document.getElementById("fullscreen")) return;
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    const current = () =>
      document.fullscreenElement || document.webkitFullscreenElement;
    const button = document.createElement("button");
    button.id = "fullscreen";
    button.type = "button";
    bar.append(" ", button);
    function sync() {
      const on = root.classList.contains("board-fullscreen");
      button.textContent = on ? "Exit full screen" : "Full screen";
      button.setAttribute("aria-pressed", String(on));
    }
    function set(on) {
      root.classList.toggle("board-fullscreen", on);
      sync();
      window.dispatchEvent(new Event("resize"));
    }
    button.addEventListener("click", async () => {
      if (root.classList.contains("board-fullscreen")) {
        set(false);
        if (current()) {
          try {
            await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
          } catch {}
        }
        return;
      }
      // Grow the board at once, even if the browser declines native full screen.
      set(true);
      try {
        if (request) await request.call(root);
      } catch {}
    });
    const changed = () => {
      if (!current() && root.classList.contains("board-fullscreen")) set(false);
    };
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("webkitfullscreenchange", changed);
    sync();
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initialize);
  else initialize();
})();
