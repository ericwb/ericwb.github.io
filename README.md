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
