// Keep browser fullscreen self-contained: no extra script/style download at runtime.
import { readFile, writeFile } from "node:fs/promises";
const root = new URL("../dist/", import.meta.url);
const js = (await readFile(new URL("fullscreen.js", root), "utf8")).trim();
const css = (await readFile(new URL("fullscreen.css", root), "utf8")).trim();
const pages = [
  "frogs-and-flies.html",
  ...[
    "airwolf",
    "sopwith",
    "fishing-derby",
    "cosmic-ark",
    "atlantis",
    "last-battery",
    "zaxxon",
    "demolition-derby",
    "moon-patrol",
    "spy-hunter",
    "double-dragon",
    "scorched-earth",
    "solitaire",
    "blackjack",
    "craps",
    "seaquest",
    "mahjongg-1998",
    "mahjong",
    "gem-burrow",
    "understory",
    "grumpy-worm",
    "dead-of-night",
  ].map((g) => g + "/index.html"),
];
for (const page of pages) {
  const file = new URL(page, root);
  let html = await readFile(file, "utf8");
  html = html
    .replace(
      /<script\b[^>]*src="[^"\s]*fullscreen\.js[^"\s]*"[^>]*><\/script>/g,
      "",
    )
    .replace(/<link\b[^>]*href="[^"\s]*fullscreen\.css[^"\s]*"[^>]*>/g, "")
    .replace(/<style id="arcade-screen-styles">[\s\S]*?<\/style>/g, "")
    .replace(/<script id="arcade-screen-controls">[\s\S]*?<\/script>/g, "");
  const style = `<style id="arcade-screen-styles">\n${css}\n</style>`;
  if (html.includes("</head>"))
    html = html.replace("</head>", style + "</head>");
  else html = html.replace("<style>", style + "<style>");
  const code = `<script id="arcade-screen-controls">\n${js}\n</script>`;
  if (html.includes("</body>"))
    html = html.replace("</body>", code + "</body>");
  else html = html.replace("</html>", code + "</html>");
  await writeFile(file, html.replace(/[ \t]+$/gm, ""));
}
console.log(
  `Embedded screen controls and styles in ${pages.length} game pages.`,
);
