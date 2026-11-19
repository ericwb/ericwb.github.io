// Scale the study layout up on large monitors so text and cards use the
// screen. The layout is designed for about 1440×900; phones and laptops keep
// it at 100% and rely on the responsive CSS instead.
(() => {
  const app = document.getElementById("app");
  if (!app || !CSS.supports("zoom", "1.5")) return;
  function fit() {
    const scale = Math.min(window.innerWidth / 1440, window.innerHeight / 900);
    const zoom = Math.max(1, Math.min(2, Math.round(scale * 20) / 20));
    app.style.setProperty("--study-zoom", String(zoom));
  }
  window.addEventListener("resize", fit);
  fit();
})();
