# Little Arcade

A collection of browser remakes hosted together on GitHub Pages.

- `dist/index.html`: game-selection screen.
- `dist/frogs-and-flies.html`: Frogs and Flies, with CPU difficulty, local multiplayer and a secret classic mode (Ctrl+Shift+C).
- `dist/sopwith/index.html`: Sopwith, a modern biplane game with flight, dogfights, bombing runs, runway resupply and a sunset victory flight.

## Play locally

Open `dist/index.html`, or serve the folder with `python3 -m http.server 8000 --directory dist` and visit http://localhost:8000.

## Checks

Run `node tests/sopwith-map.cjs` and `node tests/sopwith-manual.cjs` to verify map proportions, structure foundations, airstrips, animal interactions, scoring, collision behavior, autopilot and patrol territories.

## Publishing

The intended library address is `https://ericwb.github.io/`, using the repository `ericwb/ericwb.github.io`. Individual game routes are `/frogs-and-flies.html` and `/sopwith/`. Relative links work at this root address as well as under a project subdirectory.

GitHub Pages deploys `dist/` automatically on pushes to `main`. Repository Settings → Pages must use **GitHub Actions**. The repo can remain private with GitHub Pro; the published games are public.

The arcade uses relative links so both games work under the same repository URL. Add future games in their own directories and link them from the selection screen.

## Credits

Frogs and Flies audio attribution: `dist/audio-credits.txt`.

Sopwith uses five aircraft, five bombs per load, manual-based scoring, practice mode and an H-key home autopilot. The in-game field guide links to the original manual: https://fragglet.github.io/sdl-sopwith-builds/tags/sdl-sopwith-2.9.0/doc/sopwith-emscripten.html.

Sopwith is an independent browser reimagining of David L. Clark’s game. The game engine and illustrations are new. Original mission terrain heights and object positions are provided separately in `dist/sopwith/original-map.js` under GPL-2.0-or-later; attribution and the license are alongside that data file. Learn about the original and SDL port at https://fragglet.github.io/sdl-sopwith/.


## Classic Doom

Play at https://ericwb.github.io/doom/ . Replaces Hellgate with a browser port of classic Doom using the original game data. Includes the original shareware episode (nine levels). Full Doom / Doom II IWADs can be selected locally, without uploading them. The old `/hellgate/` URL redirects to `/doom/`.

Uses mrdoob's GPL-2.0 `three-doom` port, pinned at `445dbf41f2fcf032c6dfce2a630851e00b9c6634`, with locally vendored Three.js 0.184.0. The default Modern mode uses 96 hand-created DHTP HD wall/floor replacements, physically based materials with bump/emissive maps, dynamic sector lights, a shadow-casting view light, 307 smooth animated model frames derived from Cheello’s Voxel Doom, and native 3D weapons. It opens the first map directly with the chosen original difficulty. Classic 4× upscaling and original-pixel modes remain available. Launcher changes also add local IWAD selection and shared gesture-unlocked audio. Game rules, maps, monster definitions, weapons, HUD, menus, sound and music use the original data and upstream port.

The unchanged `doom19s.zip` distribution is hosted intact; its WAD is unpacked in browser memory. No registered Doom data is committed. See `dist/doom/CREDITS.txt` and included licenses for provenance, source access, and modifications. All runtime scripts are served locally. Requires WebGL 2 and a browser supporting `DecompressionStream('deflate-raw')` for shareware extraction. Serve `dist/` over HTTP for local play.

Controls: arrows move/turn, Ctrl fires, Shift runs, Alt + arrows strafes, Space uses, 1–7 selects weapons, Tab opens the automap, Esc opens menus, F2/F3 saves/loads. Click the level to capture the mouse. Progress and settings use browser storage.

Run `node tests/doom.mjs` for distribution integrity, original episode content, WAD validation, original rendering helpers, and 90 upstream regression cases. `node tests/doom-modern.mjs` checks all model frames, smooth mesh winding, facing and animation, HD asset coverage, physical materials, shadow lighting, and 3D weapons. `node tests/doom-boot.mjs` boots the actual original E1M1 engine and advances 80 frames with modern mode enabled across mocked GPU/audio boundaries. Checks do not render WebGL or verify audible sound.


Modern graphics assets total about 14 MB, downloaded once and browser-cached. The first launch builds the 3D animation meshes (about six seconds in the local CPU check); progress appears in the launcher. Three.js/WebGL memory use is higher in Modern mode. Modern model/material coverage targets original Doom; Doom II-only monsters and uncovered textures retain their original artwork. Cheello’s 3D designs are converted into smooth meshes; they are not new photorealistic character models. Source credits, pinned resource revisions, and permissions are included in `dist/doom/assets/modern/`. `scripts/package-doom-graphics.py` packages a downloaded staging manifest and resources using `cwebp`.


Modern rendering corrections: the HUD is now drawn at native window resolution (health/armor bars, ammunition, keycards, crosshair and messages), and the world uses the full window. Medkits and stimpacks have 3D case models. `npm ci --ignore-scripts` installs development-only validators; no npm packages are loaded by the game. `npm run test:doom` additionally compiles the material's real injected GLSL chunks using glslang, rasterizes the HUD with native Skia Canvas, and boots all nine Episode 1 maps to check for remaining visible flat sprites and bitmap HUD draws. These are shader, Canvas and engine checks; they do not replace a live browser GPU test.
