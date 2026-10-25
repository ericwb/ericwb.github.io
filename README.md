# Little Arcade

A collection of browser remakes hosted together on GitHub Pages.

- `dist/index.html`: game-selection screen.
- `dist/frogs-and-flies.html`: Frogs and Flies, with CPU difficulty, local multiplayer and a secret classic mode (Ctrl+Shift+C).
- `dist/fishing-derby/index.html`: Fishing Derby, with a race to 99 pounds, six fish depths, first-hook reel priority, shark steals, CPU difficulty and local two-player play.
- `dist/sopwith/index.html`: Sopwith, a modern biplane game with flight, dogfights, bombing runs, runway resupply and a sunset victory flight.

## Play locally

Open `dist/index.html`, or serve the folder with `python3 -m http.server 8000 --directory dist` and visit http://localhost:8000.

## Checks

Run `node tests/sopwith-map.cjs` and `node tests/sopwith-manual.cjs` to verify map proportions, structure foundations, airstrips, animal interactions, scoring, collision behavior, autopilot and patrol territories.

## Publishing

The intended library address is `https://ericwb.github.io/`, using the repository `ericwb/ericwb.github.io`. Individual game routes are `/frogs-and-flies.html`, `/sopwith/` and `/fishing-derby/`. Relative links work at this root address as well as under a project subdirectory.

GitHub Pages deploys `dist/` automatically on pushes to `main`. Repository Settings → Pages must use **GitHub Actions**. The repo can remain private with GitHub Pro; the published games are public.

The arcade uses relative links so all games work under the same repository URL. Add future games in their own directories and link them from the selection screen.

## Credits

Frogs and Flies audio attribution: `dist/audio-credits.txt`.

Sopwith uses five aircraft, five bombs per load, manual-based scoring, practice mode and an H-key home autopilot. The in-game field guide links to the original manual: https://fragglet.github.io/sdl-sopwith-builds/tags/sdl-sopwith-2.9.0/doc/sopwith-emscripten.html.

Sopwith is an independent browser reimagining of David L. Clark’s game. The game engine and illustrations are new. Original mission terrain heights and object positions are provided separately in `dist/sopwith/original-map.js` under GPL-2.0-or-later; attribution and the license are alongside that data file. Learn about the original and SDL port at https://fragglet.github.io/sdl-sopwith/.


## Fishing Derby

Play at https://ericwb.github.io/fishing-derby/ . Original Canvas artwork and game code, based on the 1980 Activision manual. Six fish rows score 2/2/4/4/6/6 pounds; the first hook gets exclusive fast-reel priority. A shark can steal a hooked fish, and fish respawn from their original side. The first angler to reach 99 wins, followed by a catch celebration and result screen.

You vs CPU offers Easy, Normal and Hard. Local two-player mode uses WASD + Space and arrows + Enter. Against the CPU, either WASD or arrows moves your hook and Space reels. P/Esc pauses. Touch controls and standard gamepads are supported. The optional precise-bite setting uses the original expert-style smaller bite window. CPU difficulties add different reaction speed, aim and pacing; Easy favors shallower fish.

No runtime dependencies or ROM files. The artwork on the arcade chooser is a rendered capture from the same drawing code as the game. `dist/fishing-derby/credits.txt` records the manual reference and shared splash attribution.

Checks: `node tests/fishing-derby.mjs` tests hook/catch/reel/shark/respawn/scoring/win rules and complete CPU derbies. `node tests/fishing-derby-ui.mjs` tests keyboard, touch, multiplayer input isolation, pause/resume, results and canvas-state balance with a mocked DOM. Artwork was rendered and inspected using native Canvas; browser interaction/audio still need a live playtest.
