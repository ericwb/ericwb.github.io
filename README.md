# Little Arcade

A collection of browser remakes hosted together on GitHub Pages.

- `dist/index.html`: game-selection screen.
- `dist/frogs-and-flies.html`: Frogs and Flies, with CPU difficulty, local multiplayer and a secret classic mode (Ctrl+Shift+C).
- `dist/chinese-checkers/index.html`: Chinese Checkers on the six-pointed star for 2, 3, 4 or 6 players, against Easy, Medium or Hard computer players or friends on the same device, with chained hops, Hint and Undo.
- `dist/fox-and-geese/index.html`: Play either side against the computer or share the board locally, with 15-goose Classic and 17-goose Escape rules.
- `dist/fishing-derby/index.html`: Fishing Derby, with a race to 99 pounds, six fish depths, independent fast reeling, line tension, a rare trophy fish, weed beds, shark steals, CPU difficulty and local two-player play.
- `dist/gem-burrow/index.html`: Gem Burrow, an original tunnelling arcade game: dig for gems as Pip the mole, drop treasure chests on worms and beetles, fire a recharging lamp spark and eat crawlers after a glowshroom. Run `node scripts/render-gem-burrow-preview.mjs` (usage in its header) to rebuild the cover and preview.
- `dist/sopwith/index.html`: Sopwith, a modern biplane game with flight, dogfights, bombing runs, runway resupply and a sunset victory flight.

- `dist/cosmic-ark/index.html`: meteor defense and planetary creature rescue.
- `dist/atlantis/index.html`: three-cannon city defense against the Gorgon fleet.
- `dist/last-battery/index.html`: Last Battery, an original hilltop anti-aircraft game: cut parachutes, crush landed troops and hold both sandbag walls.
- `dist/double-dragon/index.html`: detailed street brawling, four missions and local two-player co-op.
- `dist/scorched-earth/index.html`: sequential tank artillery, destructible mountains, weapon shopping and local multiplayer.
- `dist/seaquest/index.html`: underwater rescue, six-diver deliveries, oxygen management, sharks, submarines and a persistent surface patrol.
- `dist/japanese-n4/index.html`: adaptive JLPT N4 practice with a personal question bank.
- `dist/mahjong/index.html`: Mahjong: solitaire with hand-drawn tiles, animation, three layouts and solvable deals, plus a four-player Hong Kong game against three computer players.
- `dist/blackjack/index.html`: Blackjack from a six-deck shoe with doubles, splits, surrender, insurance and basic-strategy hints, using the Solitaire card decks.
- `dist/craps/index.html`: Craps on a full Las Vegas layout: pass and don't pass, come bets, 3-4-5x odds, place bets, the field, hardways and one-roll bets, with tumbling 3D dice and hints.
- `dist/sudoku/index.html`: Sudoku with four technique-graded levels, pencil notes, undo and explained hints.
- `dist/grumpy-worm/index.html`: Grumpy Worm, an original photoreal side-scroller: crawl over three forest floors and dig tunnels beneath them, with a robin above and a mole below.
- `dist/dead-of-night/index.html`: Dead of Night, an original top-down twin-stick shooter inspired by Dead Nation: four blacked-out streets and an endless mode, torchlight, hordes, safehouse shops and local co-op.
- `dist/understory/index.html`: Understory, an original light puzzle: grow a seedling into a great tree, one branch, root and season at a time, against neighbors who want the same light.
- `dist/mahjongg-1998/index.html`: Mahjongg 1998, the 1998 Java applet tile-matching game, ported to the browser. (Not `/mahjongg/`: the original ericwb/mahjongg repo has its own GitHub Pages site at that address, which takes precedence.)

## Chinese Checkers

Open `/chinese-checkers/` or choose Chinese Checkers in the arcade. Choose 2, 3, 4 or 6 players; you play Red at the bottom against computer players or pass the device between friends. Select a marble, then a marked hole: a step goes to a neighboring hole, and hops over single marbles chain as far as they lead. Marbles may pass through other points but only stop in their own home or goal, and a rival's marbles left at home count toward your goal, so nobody can block a finish. Hint asks the Hard player for a move; Undo takes back your last move. The game in progress, setup and sound setting are saved in the browser, and wins against the computer show on the arcade card.

`model.mjs` holds the rules and the computer players (Easy is noisy and greedy; Hard also looks one move of its own ahead and avoids opening long hops for the next player). `art.mjs` draws the SVG board and marbles, `audio.mjs` synthesizes the marble sounds and `game.mjs` handles input, animation and saving. Run `node tests/chinese-checkers.mjs` for the rules and computer-game checks and `node scripts/render-chinese-checkers-preview.mjs` to rebuild the cover and preview video with rsvg-convert and FFmpeg.

## Grumpy Worm

Open `/grumpy-worm/` or choose Grumpy Worm in the arcade. Left/right or A/D crawl, at a worm's pace over rocks. Down digs in, and all four arrows (or WASD) then steer freely through the soil; reaching the surface again brings him out. There is no jump: puddles stop him and have to be passed underneath, and rock can be neither dug nor surfaced through. Tunnels stay open behind him, and his body follows them. Ants and beetles hurt to touch but go flying when he comes up beneath them. A robin hunts the surface in some stretches (dig in, or stand under a toadstool or log) and a mole hunts the deep soil in others: it rumbles, then charges at the depth where it heard him, so dig out of its way or surface. Berries lie on the ground and in the soil; three acorns are buried in each part. Worm casts are checkpoints. Touch and gamepad controls are supported, and best score, unlocked parts and sound are saved in the browser.

`model.mjs` holds the rules and physics, `render.mjs` the WebGL 2 renderer (the worm is a live mesh lit by the forest panoramas), `audio.mjs` the synthesized sound and `game.mjs` input, moods and menus. `levels.json` is the level design. The scenery is built and path-traced from it in Blender, and `terrain-N.json` is the collision taken from the same geometry, so **after changing a level's ground, rocks, toadstools, logs or puddles, rerun the art**: `scripts/grumpy-worm/fetch-assets.py DIR` downloads the CC0 photoscans, then `scenery.py`, `creatures.py` and `pack.py` (usage in each header) render and pack everything. Moving berries, creatures or checkpoints needs no render. Run `node tests/grumpy-worm.mjs`: a look-ahead player proves every level can be finished unhurt and every berry and acorn reached. `scripts/render-grumpy-worm-preview.mjs` records the cover and carousel preview.

## Dead of Night

Open `/dead-of-night/` or choose Dead of Night in the arcade. It is inspired by Housemarque's Dead Nation; the name, streets, story, art, sound and code are original. WASD walks, the mouse aims, a click fires and holding charges a rifle shot that goes through a crowd. Space rushes, right click or F is melee, E searches and starts winches, G throws, X changes the throwable, Q or the wheel changes weapon and R reloads. A gamepad (left stick, right stick, triggers) and touch also work. For two players, the second uses a gamepad, or the arrows with Enter to fire (it aims itself), / to rush and . to throw. Stand by a fallen partner to revive them.

Each mission is a route with packs of the dead, shut gates whose noisy winches start a siege, and safehouses that save progress and sell weapons, gear and throwables. The dead come to noise and light: flares and car alarms pull them away, and shot cars explode. Golden orbs raise the score multiplier and being hit lowers it. The run in progress, unlocked missions, options and best score are saved in the browser.

`levels.mjs` holds the mission scripts and the seeded street generator, `model.mjs` the rules, `render.mjs`, `meshes.mjs` and `shaders.mjs` the WebGL 2 renderer (everything is modelled in code, with shadow maps for the torches and the moon), `audio.mjs` the synthesized sound and `game.mjs` input, menus and saving. Run `node tests/dead-of-night.mjs`: a test player finishes every mission alone and in co-op. `scripts/render-dead-of-night-preview.mjs` records the cover and carousel preview from the real page.

## Understory

Open `/understory/` or choose Understory in the arcade. Each turn is a season. Sunlight slants from the left in spring, falls straight down in summer and slants from the right in autumn; one layer of leaves cuts full light (3) to 1 and a second leaves nothing. Spend sugar on branches (2), roots (2), regrown leaves (1) or a thicker trunk (6, 10, 14, 24), which raises the height limit, holds a wider crown and must stand on 3, 6, 10 or 14 pieces of root. A season makes as much sugar as the lower of sun and water, less 1 for every five pieces of wood. Leaves dark for two seasons wither, neighbors live by the same rules and prices as the player and show where they grow next, and the storm after autumn snaps a crown that leans too far. Have an old-growth trunk (the fifth and last stage) and reach a glade's height and sun in one season to win; the player's tree is a species from its forest, for looks only; quicker wins earn more stars. There are eight glades plus wild ones, and every play grows a different forest: the starting spot, the neighbors' places and habits and the soil are drawn from 240 layouts checked in advance to be winnable. The game in progress, stars and sound setting are saved in the browser, and the arcade card shows the total stars.

`model.mjs` holds the rules as pure functions on plain-data states, `levels.mjs` the glades, `gardener.mjs` a look-ahead player that gives hints and sets the star targets, `art.mjs` the canvas drawing, `audio.mjs` the synthesized sound and `game.mjs` input, animation and saving. `forests.mjs` lists the checked layouts; after changing rules or glades, rebuild it with `node scripts/build-understory-forests.mjs` (under a minute), then run `node tests/understory.mjs`, which checks the rules and replays a win in every forest. `scripts/render-understory-preview.mjs` records the cover and carousel preview from the real page (usage in its header).

## Blackjack

Open `/blackjack/` or choose Blackjack in the arcade. Six decks, dealer stands on all 17s, blackjack pays 3 to 2 and insurance pays 2 to 1. Double on any two cards (also after a split), split to four hands (split aces take one card each), and surrender half a bet before taking a card. The shoe is reshuffled at the cut card, 78 cards from the end. The bank starts at $1,000 with a $5 minimum and $1,000 maximum bet; going broke offers a fresh $1,000. The bank, a round in progress and the lifetime record are saved in the browser, and the arcade card shows the best bank.

The cards, faces, the four deck designs and the card sounds come straight from Solitaire (`dist/solitaire/engine.mjs`, `cards.mjs` and `sounds/`). Crimson, Deco and Gold unlock at a $2,000, $3,500 and $5,000 bank, or as soon as they are unlocked in Solitaire. **Hint** (or `?`) gives the basic-strategy play with a reason. Keys: Space deals, H hit, S stand, D double, P split, R surrender, Y/N insurance, 1–4 add chips, C clears the bet; tapping the felt while cards are moving hurries the dealer.

Run `node tests/blackjack.mjs` for the rules, payouts, insurance, splits, surrender, basic strategy, and a 40,000-hand session that checks every card and dollar is accounted for. The cover and carousel preview are recorded from the real page by `scripts/render-blackjack-preview.mjs` (usage in its header).

## Craps

Open `/craps/` or choose Craps in the arcade. Pick a chip from the rack and tap the felt to bet; right-click or Shift-click a spot to take a chip back. The come-out roll wins the pass line on 7 or 11, loses on 2, 3 or 12, and otherwise sets the point (the ON puck); the point must repeat before a 7. The layout has Pass and Don't Pass (12 is barred), Come and Don't Come, odds behind them at 3-4-5x (lay up to 6x) paying true odds, place bets on 4–10, the Field (2 pays double, 12 triple), the four hardways and one-roll bets (Any Seven, Any Craps, 2, 3, 11 and 12). Place bets, hardways and odds on come bets are off on the come-out. Winning bets stay up as at a real table; odds and come points come back with their winnings, paid to the cent. Line, place and field bets have a $5 minimum, propositions $1, and each spot a $1,000 limit. The bank starts at $1,000.

**Hint** (or `?`) suggests the next bet with its house edge: the line, then full odds, then a come bet, and it points out the expensive bets. Hovering a spot shows what it pays and its edge. **Rebet** puts back what the last roll took. Keys: Space or R rolls, 1–5 pick a chip, U undoes the last chip, C clears, B rebets. The dice are CSS 3D cubes thrown against the back wall. Ivory, Onyx and Gold dice unlock at a $2,000, $3,500 and $5,000 bank, here or in Blackjack. The dice and chip sounds are from Kenney's CC0 Casino Audio (see `dist/audio-credits.txt`).

Run `node tests/craps.mjs` for every bet's resolution and payout, contract bets, odds limits, minimums, hints and a 400,000-roll session that checks money is conserved roll by roll and that each bet's long-run cost matches its published house edge. The cover and carousel preview are recorded from the real page by `scripts/render-craps-preview.mjs` (usage in its header).

## Japanese Study

Open `/japanese-n4/` or choose Japanese Study in the arcade. Practice kanji, vocabulary, synonyms, grammar, reading, listening, or a mix. Synonyms shows a word and asks for the one with the same meaning; every word in that quiz comes from the 913-word vocabulary set. Each round has ten multiple-choice questions with immediate explanations. A missed question returns after roughly three other answers; correct recall increases its interval. Progress, best score, and question-bank edits are saved in this browser's local storage.

After you answer a Kanji, Vocabulary, or Synonyms question, the feedback shows the word in an example sentence with an English translation (905 of 989 words have one). The sentences come from the [Tatoeba](https://tatoeba.org) Tanaka Corpus (CC-BY 2.0 FR) as indexed by the EDRDG. Every kanji in a sentence has furigana. Readings come from the kuromoji morphological analyzer, cross-checked against the corpus's word index, and the studied word always uses the reading taught in the quiz. To rebuild `dist/japanese-n4/word-examples.mjs`, download and unzip http://ftp.edrdg.org/pub/Nihongo/examples.utf.gz, then run `python3 scripts/build-japanese-n4-examples.py examples.utf`, `npm install --no-save kuromoji@0.1.2`, and `node scripts/add-japanese-n4-example-furigana.mjs` (in that order; the second script finishes the file the first one writes).

The Question bank screen lets you add, edit, and remove questions, import a JSON set, export the full deck, and download a JSON template. Each question needs a category, prompt, four choices, the zero-based correct-answer number (`0` = choice 1, `3` = choice 4), and an explanation. Reading questions also need `passage`. Listening questions need `audioText` for Japanese browser speech synthesis or `audioUrl` for a hosted recording. JSON imports accept either an array of questions or `{ "questions": [...] }`; matching IDs update existing questions. Export your bank as a backup if you change browsers or clear site data.

The built-in **JLPT N4 (2012)** has 97 items: 34 vocabulary, 25 grammar, 10 reading, and 28 listening. Eighty-seven questions have selectable text, with the original scan available as an optional reference. The remaining ten require printed pictures; four vocabulary questions retain their printed glyph choices because the visual distinction is the test. The answers come from the supplied official key. Listening uses the original recordings at the [official JLPT sample page](https://www.jlpt.jp/e/samples/sampleindex.html); no MP3 files are redistributed. The official [site policy](https://www.jlpt.jp/e/policy.html) permits reuse of the question material for free Japanese-language education with source attribution, while the listening recordings have additional third-party rights. Study progress is saved only in the browser. Run `python3 scripts/build-jlpt-2012.py` after rendering the four source PDFs with `scripts/jlpt-2012-render.swift` to rebuild the assets.

The **JLPT N4 (2012)** and **JLPT N4 (2016)** sets record first-pass answers in browser storage and show a practice result after every question has been visited. Their section estimates use the percentage correct in Language Knowledge/Reading and Listening, with the [official N4 pass marks](https://www.jlpt.jp/sp/e/guideline/results.html) of 38/120, 19/60, and 90/180 overall. The real JLPT uses [scaled scores based on answer patterns](https://www.jlpt.jp/e/about/pdf/scaledscore_e.pdf), so these practice estimates are not official scores or guaranteed pass predictions. Resetting a book also resets its practice result.

For **JLPT N4 (2012)** and **JLPT N4 (2018)**, press **Start test** (next to **Practice**) to take it like the real exam. Each section is timed as printed on the official booklets: Vocabulary 30 minutes, Grammar · Reading 60 minutes, and Listening 35 minutes. Choosing an answer only selects it. You can move back and forth within the current section, but a section closes for good when you end it or its clock runs out. The clock keeps running if you leave the page. At the end you get a JLPT-style score report: section scores out of 120 and 60, a total out of 180, pass/fail against the sectional and overall pass marks, and A/B/C reference grades for vocabulary and grammar. Test mode never changes practice-mode progress. Run `node tests/japanese-n4-test-mode.mjs` for its timing and scoring checks.

The 40 starter questions are original practice items informed by the [official JLPT N4 question types](https://www.jlpt.jp/e/guideline/testsections.html). This is an independent practice game, not an official exam. Run `node tests/japanese-n4.mjs` for the item validator and review scheduler checks.

Seaquest controls: arrows or WASD move the submarine, hold Space to fire, and P or Escape pauses. Save six divers and surface for points, oxygen, and a harder wave. Touch and gamepad controls are supported. Its rules follow the original Activision manual; `dist/seaquest/credits.txt` records the reference. The submarines use a long, slim military profile inspired by the supplied reference, with torpedoes launching from the bow. All graphics, code, and synthesized effects are new.

## Play locally

Serve the buildless arcade over HTTP (the module-based games require a server) with `python3 -m http.server 8000 --directory dist` and visit http://localhost:8000.

## Checks

Run `node tests/sopwith-map.cjs` and `node tests/sopwith-manual.cjs` to verify map proportions, structure foundations, airstrips, animal interactions, scoring, collision behavior, autopilot and patrol territories.

## Publishing

The intended library address is `https://ericwb.github.io/`, using the repository `ericwb/ericwb.github.io`. Individual game routes are `/frogs-and-flies.html`, `/sopwith/`, `/fishing-derby/`, `/cosmic-ark/` and `/atlantis/`. Relative links work at this root address as well as under a project subdirectory.

GitHub Pages deploys `dist/` automatically on pushes to `main`. Repository Settings → Pages must use **GitHub Actions**. The repo can remain private with GitHub Pro; the published games are public.

The arcade uses relative links so all games work under the same repository URL. Add future games in their own directories and link them from the selection screen.

## Credits

Frogs and Flies audio attribution: `dist/audio-credits.txt`. Fox and Geese mixes recorded geese, dog-bark and wood sounds (public domain and CC BY-SA, credited there) with `node scripts/render-fox-and-geese-audio.mjs`. The carousel attract demo (`dist/previews/frogs-and-flies.mp4`) and the cover (`dist/assets/frogs-and-flies-cover.png`) are recorded from the real game in headless Chrome, with a seeded CPU playing both frogs, by `scripts/render-frogs-and-flies-preview.mjs` (usage in its header).

Sopwith uses five aircraft, five bombs per load, manual-based scoring, practice mode and an H-key home autopilot. The in-game field guide links to the original manual: https://fragglet.github.io/sdl-sopwith-builds/tags/sdl-sopwith-2.9.0/doc/sopwith-emscripten.html.

Sopwith is an independent browser reimagining of David L. Clark’s game. The game engine and illustrations are new. Original mission terrain heights and object positions are provided separately in `dist/sopwith/original-map.js` under GPL-2.0-or-later; attribution and the license are alongside that data file. Learn about the original and SDL port at https://fragglet.github.io/sdl-sopwith/.


## Fishing Derby

Play at https://ericwb.github.io/fishing-derby/ . Original Canvas artwork and game code, based on the 1980 Activision manual. Six fish rows score 2/2/4/4/6/6 pounds and each angler fast-reels independently. A shark can steal a hooked fish, and fish respawn from their original side. The first angler to reach 99 wins, followed by a catch celebration and a result screen with each angler's catch tally.

Reeling while a hooked fish makes a run strains the line. A LINE meter under the catch status turns amber, then red; at full strain the line snaps, the fish bolts free and nothing scores. Heavier fish strain faster: a held reel never snaps a 2 lb fish but nearly always snaps a 6 lb one, so ease off during runs. Trophy fish take turns cruising fast along the seabed, one at a time: a 10 lb blue marlin and an 8 lb bluefin tuna (first after 18–38 s, then every 28–50 s) and fights hardest. Mirrored weed beds near the bottom of each angler's water slow the hook, slow a hooked fish's ascent and add strain. The CPU eases off its line too; Easy and Normal sometimes reel greedily and snap.

You vs CPU offers Easy, Normal and Hard. Local two-player mode uses WASD + Space and arrows + Enter. Against the CPU, either WASD or arrows moves your hook and Space reels. P/Esc pauses. Touch controls and standard gamepads are supported. The optional precise-bite setting uses the original expert-style smaller bite window. CPU difficulties add different reaction speed, aim and pacing; Easy favors shallower fish.

No runtime dependencies or ROM files. The artwork on the arcade chooser is a rendered capture from the same drawing code as the game. The carousel's attract demo (`dist/previews/fishing-derby.mp4`) is recorded from a seeded CPU derby with `scripts/render-fishing-derby-preview.mjs`; the script's header has the ffmpeg command. `dist/fishing-derby/credits.txt` records the manual reference and shared splash attribution.

Checks: A crab walks the seabed as scenery and can't be hooked. `node tests/fishing-derby.mjs` tests hook/catch/reel/shark/respawn/scoring/win rules, line tension and snaps, the marlin and tuna trophies, the uncatchable crab, weed beds and complete CPU derbies. `node tests/fishing-derby-audio.mjs` checks the synthesized reel: ratchet clicks at crank speed, whirr, drag buzz while a fish takes line, per-pier stereo panning and silence when paused or muted. `node tests/fishing-derby-ui.mjs` tests keyboard, touch, multiplayer input isolation, pause/resume, results, records, announcements and canvas-state balance with a mocked DOM. Artwork was rendered and inspected using native Canvas; browser interaction/audio still need a live playtest.

## Cosmic Ark

Play at **https://ericwb.github.io/cosmic-ark/**, or choose Cosmic Ark from the arcade. This independent browser remake follows the two-part loop from Imagic's 1982 Atari 2600 game: four-direction meteor defense, followed by shuttle rescue of two creatures. All graphics and synthesized sound are new.

- **Arrows / WASD:** tap a direction to shoot during meteor defense; release between shots. During rescue, the same controls fly the shuttle. Down launches; fly up into the central docking bay to return.
- **Hold Space:** tractor beam. Stay above a creature, within beam range, until it is aboard. Releasing early drops it.
- **P / Escape:** pause. Touch directional and beam buttons are available on touch devices.
- Choose Easy, Normal, or Hard. Meteor speed, attack frequency, and surface defenses increase through successive sectors. Missions continue until the Ark runs out of energy.

The mothership uses the original's broad red split-hull silhouette and luminous horizontal core. Space travel uses a scattered starfield and textured, tumbling asteroid sprites. During meteor defense, the Ark and its incoming trajectories are centered in the playable area beneath the HUD. Both views use the same mothership size. Planets have distinct dunes, forests, ice spires, volcanic ridges, mesas and luminous flora, with zero to three moons of different sizes, colors and phases, sometimes ringed. Each planet also has distinct alien anatomy, colors and markings: leg and arm counts vary independently from zero to eight, and eye counts range from one to six. Later planets recombine those traits with new lunar layouts and terrain. The tractor beam establishes a quick, forgiving lock and holds the shuttle stationary whenever Space is held, including when the beam is empty. Release Space to move again; releasing it before boarding drops the alien. Beam half-width/reach are 35/280 pixels on Easy, 30/260 on Normal, and 25/240 on Hard.

Planetary defense emitters move vertically in unison. They pause on the firing row and flash together before an instantaneous horizontal zap connecting their inward-facing tips. Move up or down during the flash to avoid it. Difficulty changes the interval and warning duration.

Energy and scoring: 40 starting energy, 1 energy per shot, 1 regained per meteor destroyed, 10 regained per creature captured; a single meteor impact destroys the mothership and ends the mission; 10/30 points for normal/wavering meteors and 1,000 for completing a planet. Return both creatures before the alarm to refill energy. A repeating alarm announces a visible asteroid entering the current planet scene. Abort the pickup and dock, then tap toward that same incoming asteroid to fire from the Ark. The planet, emitters, natives and asteroid remain in place throughout docking and defense. When the threat is over, resume the rescue or depart with a full shuttle. Later space-travel encounters occur between planets. New graphics, timings and difficulty settings are adaptations rather than cycle-accurate emulation.

Serve the buildless arcade over HTTP (ES modules require a server):

```sh
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000/cosmic-ark/`. No build step or dependencies are required.

Validation: `node tests/cosmic-ark.mjs` covers directional firing, fuel, collisions, stationary beam pickups and immediate movement on release, release-to-drop behavior, synchronized flash-then-zap emitters, vertical dodging, visible same-planet asteroid defense, cargo persistence, fatal meteor impacts in space and over planets, and full-sector runs on every difficulty. `node tests/cosmic-ark-ui.mjs` checks keyboard and touch controls, pause/resume, focus loss, results/restart, and Canvas state using a mock DOM. Native Canvas renders were visually inspected; these checks do not substitute for a browser/audio playtest.

## Atlantis

Play **https://ericwb.github.io/atlantis/** or choose Atlantis from the arcade. This independent remake follows Dennis Koble / Imagic's 1982 Atari 2600 game with three fixed firing posts, seven city installations, four descending enemy lanes and a city-loss escape sequence.

- **A / S / D:** fire the left, central or right cannon. The original joystick pattern also works: **left/right + Space** selects a side sentry, and **Space alone** fires the center. Each battery supports one projectile in flight, so lead the moving ships and time each shot.
- **Local co-op:** **A / Space** controls the left sentry; **L / Enter** controls the right. The center cannot fire. Players share the city and score. Both posts support held fire as a modern convenience.
- Click or hold the battery buttons for mouse/touch play. Standard gamepads use the horizontal stick and primary button; two pads can share co-op.
- **P / Escape:** pause the entire simulation. Full defense, side-batteries mode, local co-op and Practice reflect the original game variations; Hard is an added speed setting.

The Acropolis shields the other six installations. Once destroyed, those districts become vulnerable; the side sentries cannot be destroyed. The small, faster Bandit bomber gives an audible approach warning and clears other ships currently in the sky when destroyed. Only the Bandit receives points for that blast.

Regular ships score 100 points from the center or 200 from a side; Bandits score 1,000 / 2,000. Each surviving installation adds 500 points at wave end. Every 10,000 points earns a rebuilding credit. Credits are banked until needed, and rebuilding prioritizes the Acropolis. When all seven installations are lost with no reserve credits, the city falls and an escape craft departs before results appear. Best scores are stored locally for each operation/difficulty combination.

The original manual and screenshot guided the rules, city layout and fixed-cannon silhouettes. This is a new implementation with original Canvas artwork and synthesized Web Audio, not a ROM or emulator. Modern timings, automatic-fire conveniences, Hard difficulty and input bindings are adaptations. Source references are in `dist/atlantis/credits.txt`.

Run locally with `python3 -m http.server 8000 --directory dist`, then open `http://localhost:8000/atlantis/`. No build step or runtime dependencies are required.

Checks: `node tests/atlantis.mjs` verifies shield priority, all cannon scores, one-shot limits, Bandit collateral, enemy descent and deathrays, last-chance interception, rebuilding and saved credits, co-op, evacuation, and physically fired first-wave wins at every difficulty. `node tests/atlantis-ui.mjs` verifies keyboard/touch/gamepad controls, pause/blur, co-op separation, center-disabled mode, results/restart and best-score storage with a mock DOM. Native Canvas gameplay, damaged-city and escape frames were visually inspected. A live browser/audio playtest remains unavailable.

## Last Battery

Play `/last-battery/` or choose Last Battery in the arcade. You crew a twin-barrel anti-aircraft gun on a sandbagged hill at dusk. Helicopters and transports cross the sky and drop paratroopers, and from wave 3 bombers aim at the gun. Turn with ← → (or A/D), fire with Space or ↑, and launch a flak airburst with ↓ or Shift. With a mouse the gun follows the pointer: hold the left button to fire, right button for flak. Touch screens get aim-and-fire on the sky plus on-screen buttons, and gamepads work too.

Shoot a soldier's canopy and he falls, crushing anyone who has already landed beneath him (50 points each). Landed soldiers walk to the sandbags, no further, and lie prone firing at the bunker; any who land on the roof are shot by the crew. When four are lined up on one side (five on Recruit), the last to arrive stands and winds up a grenade: kill him or thin the line with falling soldiers, wrecks or a bomb that misses within two seconds, or the grenade lands on the bunker and destroys it. Bombs that hit the gun pit cost an armor plate, and firing heats the barrels until they lock. Supply crates of armor, flak shells or coolant come from a friendly supply plane in most waves, dropped over the bunker. Hold your fire: a crate hit in the air (or caught in a flak burst) blows apart and its supplies are lost, so wait for it to land by the bunker, where the crew collect it. Don't shoot the plane either (−500). Coolant's 30 seconds start with the first shot fired after it lands. A wire crate (W) strings barbed wire across both slopes that stays up until a soldier kneels and cuts through it, which takes him 30 seconds while the others from beyond it wait; kill the cutter and the next man starts over. Shells glow only as they leave the barrel and cool to gunmetal in flight; T toggles tracers, which make every third round a bright, path-lighting tracer that still cuts parachutes and kills soldiers but sparks off aircraft, bombs and crates harmlessly; tracers are not counted toward accuracy. The sky turns on a clock: the battle opens in the afternoon, the sun sets behind the far range, the moon rises and crosses, and dawn brings the sun back, over and over. The clock's pace is nudged each wave so that full dark usually falls as a wave begins. At night aircraft show only by running lights and exhaust, and anything crossing the moon is a silhouette (the supply plane's beacon is green), and muzzle flashes, bursts and fires light the dark. Twelve medals reward feats such as holding a wave with no soldier reaching the sandbags, downing a bomber with flak, or flattening three soldiers with one; medals are achievements, kept in `localStorage` and never awarded twice, and shown in the medal case on the briefing and results screens. Now and then the drop is a rare red-chuted laser crate: a faint red beam then shines from the gun until a bomb hits the bunker, stopping on the first aircraft, soldier, crate or bomb it meets. Fire while it rests on a target and each shell leaves on a course that leads it, corrected by a few degrees at most (less on harder settings); shells always fly straight once fired. Open the page with `?laser` to try it: the laser is on from the start and comes back three seconds after a hit. Each wave you hold pays a bonus. Best scores are kept per difficulty.

Last Battery is an original game in the spirit of early-1980s home-computer turret defense games, with its own rules, original artwork and synthesized Web Audio. The attract demo behind the menu and the carousel preview use the same seeded model and demo gunner (`autopilot` in `model.mjs`).

Run `node tests/last-battery.mjs` for turning, heat and overheating, lead aiming, two-hit bombers, canopy versus body hits, crushing, the prone line at the sandbags and its grenade thrower, roof landers, barbed wire, the day and night cycle and its alignment with waves, every medal and medal ownership, bomb damage, flak, crates, laser guidance, tracers and the friendly supply plane, wave bonuses, determinism and full idle and demo games. Run `node tests/last-battery-ui.mjs` for keyboard, mouse, touch and gamepad controls, pause and blur, results and per-difficulty best scores. Rebuild the cover and preview with `node scripts/render-last-battery-preview.mjs` (instructions at the top of the script). The aircraft, soldier and supply drop sprites (`aircraft/`, `soldier.png` and `cargo/` in `dist/last-battery/`) are rendered from the 3D models in `scripts/last-battery-aircraft/` (`models.mjs`, `soldiers.mjs` and `cargo.mjs`); rebuild them with `node scripts/last-battery-aircraft/bake.mjs` before the cover and preview.

## Zaxxon

Play `/zaxxon/`, the seventh game in the arcade. This is a newly drawn isometric remake inspired primarily by Sega’s arcade game, rather than the Atari 2600 port’s different viewpoint. It is not an emulator or a cycle-accurate port.

Left/right or A/D steer across the deck; down/S climbs and up/W dives, as with a flight stick. Select Direct pitch to reverse altitude controls. Hold Space or Z to fire. P/Esc pauses. Touch controls and a gamepad are supported.

Cross the first fortress, fight through deep space, enter the second fortress, then face Zaxxon. Shots must match target altitude; tanks replenish fuel. Wall apertures require lateral and vertical clearance. The robot’s launcher takes six hits; after ten seconds it releases its homing missile, which can still be destroyed. Cleared circuits repeat with faster enemies. Practice/Normal/Hard, extra ships, checkpoint respawns, local best score, synthesized sound and a fullscreen option are included. Stage layouts, timings, controls and difficulty are adaptations.

New Canvas artwork and Web Audio; no ROM, original sprites or recordings. See `dist/zaxxon/credits.txt`. Run `node tests/zaxxon.mjs` and `node tests/zaxxon-ui.mjs`. Native Canvas renders were inspected; browser/audio playtesting was unavailable.

## Last Car Standing — Eight-Event Tour

Play `/demolition-derby/`, the eighth arcade game. Win each event to repair, refill boost and advance with cumulative scoring. The tour ends after event eight; a defeat ends the run. Difficulty controls opponent skill, damage and field size.

1. Full-size American Derby — large 1960s–1980s inspired sedans and station wagons.
2. Full-size Oval — the same fleet, five laps on two straightaways and two semicircular bends.
3. Compact / Mid-Size Derby — coupes, hatchbacks and midsize sedans.
4. Figure Eight — the compact fleet, five full circuits through a live crossing.
5. Truck & SUV Derby — pickups and SUVs.
6. Truck & RV Figure Eight — pickups towing RV-style campers; five laps with a live crossing. Trailers pivot at their hitches, collide and take damage. The camper must remain attached to finish.
7. Minivan Derby — minivans and extended minivans.
8. King of the Hill Trailer Race — chase a moving flatbed, align behind its rear ramp and cross the open rear edge (sides/front are solid), then brake and hold a stable position on the deck for one second. First successful parked car wins the finale. This is the moving-flatbed challenge, not a last-trailer-attached demolition race.

WASD/arrows drive: W/up accelerates, S/down brakes then reverses, A/D or left/right steers. Space handbrake; Shift rechargeable boost; P/Esc pauses. Touch and gamepad are supported (left stick steering, triggers throttle/brake-reverse, A slides, B boosts). Your vehicle is gold. Front-end impacts hurt more than rear-end impacts.

Oriented vehicle collisions, class-specific silhouettes, articulated RV tow rigs, an articulated moving trailer, dust/dirt, continuous tire marks, dents, sparks, smoke, persistent round wrecks and synthesized audio. Personal best stored locally. Procedural Canvas artwork; no game ROM or external game assets. See `dist/demolition-derby/credits.txt`.

Run `node tests/demolition-derby.mjs` and `node tests/demolition-derby-ui.mjs`. Native Canvas renders of all eight events inspected; browser/audio playtesting unavailable.

Hidden round tester: press **Shift+T** to open the event selector, then choose an event and launch, or press **1–8**. Escape returns to the paused game. The console helper `DemolitionDerby.testRound(8)` also jumps directly to an event. Test runs use the selected difficulty, start fresh and do not update the saved best score.

Demolition Derby: finish in the top three to advance through the eight events. Severe impacts crumple bodywork, crack glass, and can shed wheels; missing wheels reduce handling and speed. Bumpers can briefly snag and tear loose under tension. Round-eight opponents follow the circuit before approaching the rear ramp.

Loose derby wheels now collide with cars and keep rolling after impacts. Round-six campers take four times the damage; previous placing determines the next race grid. Oval roads are 235 units wide and figure-eight roads 220.
Arena rounds engage reverse faster, with stronger braking and reverse acceleration.

All twelve games save personal best scores in browser local storage. Records are local to the browser/profile and survive reloads; clearing site data clears them. Fishing Derby instead keeps wins, losses and the fastest win for each CPU difficulty (`fishing-derby-records`); two-player games are not recorded, and the arcade card shows total wins against the CPU (`fishing-derby-wins`).


## Moon Patrol

Play `/moon-patrol/`. A new Canvas remake with a pink six-wheel lunar buggy, animated suspension, parallax mountains, Earth, paired cannons, rock debris and crater-making UFO bombs. Left/right or A/D control speed; Up/W/X jumps (release before the next jump); Space/Z fires forward and upward together. Gamepad: left stick/D-pad speed, A jump, B/X fire. Touch controls included.

Travel through A–Z, with section time bonuses at E/J/O/T/Z. Crashes return to the most recent lettered checkpoint. Three cars (five in Practice); extra cars at 10,000 and every 20,000 thereafter. Finishing Z awards 5,000 and starts a harder circuit. Mines must be jumped; rocks, tanks, UFOs and bombs can be shot. Personal best uses `moon-patrol-best` and appears on the arcade card. Modern physics, layouts and timings are adaptations; source manual and credits in `dist/moon-patrol/credits.txt`.

Checks: `node tests/moon-patrol.mjs` and `node tests/moon-patrol-ui.mjs`. These cover physics, both cannons, destructible targets, craters, retries, checkpoints, complete-course driving, input, pause, results and saved scores. Native Canvas gameplay previews were inspected; browser and audio playtesting remain unavailable.

All twelve games have fullscreen controls, an in-game exit button, retained aspect ratio and a window-filling fallback when native fullscreen is unavailable. On touch devices, the touch controls move into the fullscreen view. Verify with `node tests/fullscreen.cjs`.

Fishing Derby has a shared black boot on the seabed. Snag it near its top, then haul it up slowly; it scores no points. Once tossed ashore, it returns on the other angler’s side after a delay. It is separate from the twelve fish and the shark ignores it.

Fullscreen controls and their styles are embedded in every game page so they work without a separate fullscreen script download. After editing `dist/fullscreen.js` or `dist/fullscreen.css`, run `node scripts/sync-fullscreen.mjs`. The fullscreen check verifies all twelve pages embed the current controller and styles.

Every game uses the same header controls, ordered **Sound on/off · Pause/Resume · Full screen** at the top right. In fullscreen, that same control group moves into the game view; the fullscreen button becomes **Exit full screen**, and all three controls stay available.

The arcade carousel remembers the selected game in local storage (`little-arcade-selected-game`). Returning through LITTLE ARCADE or browser Back restores that card immediately; arrow navigation and swipes update the selection too. The stored game path ignores cache-version queries and survives reordering. Check with `node tests/arcade.mjs`.


## Airwolf

Play `/airwolf/`. An open-map helicopter combat game with original maps, missions and enemies. Each of the three operations has several missions that can be done in any order: blind the radars, free and winch up survivors, destroy depots, stop a convoy, recover flight recorders, wreck parked jets. When all are done the boss gunship arrives; shoot it down and land at base to finish.

W/S fly and reverse, A/D turn, Q/E strafe, Shift boosts (burning extra fuel), Space or click fires the cannon, J rockets, K or right-click a homing missile, Tab the tactical map, P pauses, M mutes. Touch and a gamepad also work. Hover slowly over people and crates: a rope drops from the side door, hooks on and reels them in over about two seconds, and moving off too soon drops the load; land on the H to deliver people. Fuel, ammunition and hull repairs come from crates; the base gives only a small reserve. Missile batteries need a live radar nearby. You have three aircraft per operation; the best score is kept in `airwolf-best`.

`world.mjs` holds the maps and missions, `sim.mjs` the rules (no drawing), `terrain.mjs`, `models.mjs`, `textures.mjs`, `fx.mjs` and `post.mjs` the rendering. Surfaces, vehicles and effects are generated in code; the player helicopter is `airwolf.glb`. Check with `node tests/airwolf.mjs`, which also flies each operation from start to finish. The arcade cover and carousel clip are recorded from the game by `scripts/render-airwolf-preview.mjs` (usage in its header).

## Spy Hunter

Play `/spy-hunter/`, the tenth arcade game. An independent remake with a white interceptor, civilian traffic, tire slashers, armed limousines, bulletproof rammers, hostile riders, mine-laying trucks and helicopter bombs that leave craters. Destroying a civilian costs 150 points and stops scoring for five seconds. The first 90 seconds offer free replacement cars; afterward you have three reserves plus earned extras.

Each mission is about 84 km in six themed sectors, each with its own scenery and road: **Pine Ridge** (forest, a road-works squeeze), **River Crossing** (the boathouse branch and a long railed bridge), **Red Mesa** (desert works and a rock-walled narrows), **Harbor City** (night driving with headlights and street lamps, a divided highway and a lit tunnel), **Glacier Pass** (falling snow, black ice that cuts grip, snowbank narrows) and **Coast Highway** (sunset over the ocean). Bridge rails and tunnel walls hold the car but scrape the armor; ramming hostiles into them wrecks them. At the end of each mission an armored command rig weaves ahead with a turret, mines and braking lunges: bullets only chip its plating, missiles hit hard, and destroying it pays 4,000 × mission plus 2,000 for a civilian-free mission. It escapes if the sector runs out. Missions repeat with more traffic, faster fire and a tougher rig. Each weapons-truck visit upgrades the guns (twin → rapid → spread); losing a car drops a level. Kills within three seconds chain a ×2–×4 combo. Traffic is solid: cars follow, brake and change lanes, and nothing (including the interceptor) can pass through or over another vehicle; undivided roads are one-way and divided roads carry oncoming traffic. Switchblade hubs slash a tire rather than destroying the car: it fishtails toward the cut side for a moment, and leaving the road while fighting it spins the car off and wrecks it. A missile sends the gunship spiralling down in smoke before it explodes. Missions after the first shuffle the sector order and use different road layouts (forks around wooded islands, double bridges, snowsheds) and weather (rain with reduced grip, fog, dust storms, dusk, night). Each sector also scripts set pieces: roadblocks with one open lane (+300 for a clean pass), hostile convoys, rush-hour traffic and air strikes. The boat route (about half a minute of water, with torpedo boats growing more common) launches from a quay beside the boathouse and ends on a slipway that drives straight back onto the highway. A sector banner, mission progress strip, boss bar, bomb reticles and rear-threat chevrons keep the action readable.

Arrows/WASD steer and change speed, Space fires the twin machine guns, Z deploys oil (rear flame on water), X smoke, C a homing anti-air missile, and V calls the weapons truck. Enter the truck from its rear ramp to repair and rearm. Take the signed right branch into the boathouse for a speedboat route with barrel dumpers and torpedo boats; the dock returns you to the road. Practice/Agent/Veteran settings, touch/gamepad controls, pause, the standard header/fullscreen controls and local best scores are included. The arcade remains alphabetized and remembers the selected card.

Original Canvas artwork and synthesized audio with an original spy-surf score (sequenced bass, drums, tremolo surf guitar and a boss layer; not based on any existing theme). No ROM, game recordings, original sprites or Peter Gunn theme. Scenery, vehicles and effects are drawn procedurally and cached as 2× offscreen sprites and textures; night and tunnel lighting is a half-resolution light map. Layout, damage, scoring and timings are modern adaptations. Original-manual references are in `dist/spy-hunter/credits.txt`. The arcade cover and carousel clip (`dist/previews/spy-hunter.mp4`) come from the coast boss fight via `scripts/render-spy-hunter-preview.mjs`; its header has the ffmpeg command.

Checks: `node tests/spy-hunter.mjs`, `node tests/spy-hunter-ui.mjs`, `node tests/arcade.mjs`, `node tests/fullscreen.cjs`. Tests cover physical driving and weapon hits, civilian/armor rules, sector themes and road features (bridge rails, works, median, tunnel, ice grip), sector banners, the command rig (armor, missiles, bonus, escape), mine layers, riders, gun upgrades, combos, rear-only truck boarding/rearm, the branch/boat/return trip, free replacements and reserves, survival at all difficulties, UI controls and pause transitions, saved scores, and the arcade integration. Every sector, the boss and the waterway were rendered and inspected, and the page was run in headless Chrome (60 fps, no console errors); audio not playtested.


## Double Dragon

Play `/double-dragon/`, or choose Double Dragon in the alphabetized arcade. An independent remake of the 1987 Technos Japan arcade brawler, with new high-resolution animated sprite illustrations, four painted stage backdrops, Billy/Jimmy local co-op, street weapons, stagger grabs, knees, throws and enemy bosses. Clear encounters in the city, factory, forest and hideout, defeat Willy and rescue Marian. Classic co-op rules optionally enable friendly fire and the final duel; the default is cooperative throughout.

Billy uses WASD + J punch/pick up/use, K kick, L/Space jump. Solo also accepts arrows + Z/X/C. Jimmy uses arrows + 1/2/3 (or numpad 1/2/0). Punch+Jump elbows backward; Jump+Kick gives a flying kick. Punch a staggered enemy at close range to grab, punch again to knee, or kick to throw. Two gamepads and separate touch pads are supported. Shared sound/pause/fullscreen controls and local high scores (`double-dragon-best`) match the other games.

This is a new implementation with modernized layouts, timing, AI and scoring, not a ROM port. Original generated PNG artwork is preserved in `dist/double-dragon/assets/`; runtime assets use WebP. Run `node scripts/prepare-double-dragon-assets.mjs /path/to/@napi-rs/canvas/index.js` to rebuild sprite bounds and WebPs. Reference links and asset notes are in `dist/double-dragon/credits.txt`. Audio is original synthesis, including a new bass accompaniment.

Checks: `node tests/double-dragon.mjs`, `node tests/double-dragon-ui.mjs`, and the shared arcade/fullscreen suites. Combat checks cover depth/facing, combos, jumping, grabbing and throwing, weapons, enemy telegraphs, lives, four mission transitions, rescue and the optional duel. UI checks cover solo/co-op input isolation, keyboard/touch/gamepads, pause and transitions, results/restart and saved scores. Native Canvas frames of all four stages were visually inspected. Live browser and audio playtesting remain unavailable.

Double Dragon scenery scrolls at world speed, with mirrored panels providing continuous stage coverage. Runtime sprite atlases isolate each silhouette; per-pose hand anchors keep weapons gripped while walking and attacking. Billy and Jimmy use eight registered walk frames and separate two-hand carry cycles. Hole deaths use an airborne drop clipped by the pit rim, remain hidden below the floor, and reset on respawn. `node tests/double-dragon-art.mjs` checks scenery coverage/speed, weapon attachment across poses and facings, clean knockdown crops, and the complete hole-fall/respawn sequence.

Double Dragon now follows the solo hero from the first step. Carried objects are composited in the carrier’s local hand coordinates with palms over the lower rim, rather than positioned as separate world objects above the head. `assets/animation-prompts.txt` records the built-in image-generation prompts and source files. New motion packing: `node scripts/prepare-double-dragon-motion.mjs /path/to/@napi-rs/canvas/index.js`. Native raster checks confirm that both painted buildings and pavement translate exactly with a 100-pixel camera movement.

Double Dragon pickup rendering preserves ground-object dimensions while held. The grip is lower to keep full-size objects clear of the face. Walk playback uses lower passing poses, steadier body registration and distance-based stride timing, including slower carrying; throw release retains the carried object height.

Hero locomotion now uses continuous textured leg joints and rigid boots, a longer distance-based stride, low foot clearance, and gradual start/stop blending. During support, the foot moves backward relative to the body at the same speed as forward travel, keeping it planted in world space. The torso retains a stable guard/carry pose; attack and airborne sprites remain separate. The graphics suite checks foot contact and continuity at toe-off, landing and cycle boundaries.

## Scorched Earth

Play `/scorched-earth/`, the twelfth game in the arcade. This independent browser implementation follows the sequential artillery battles in Wendell Hicken’s DOS 1.5 game: two to ten tanks, manual angle and power, wind, energy-limited firing power, destructible and falling terrain, round victories, Standard scoring, interest and shopping between rounds. Any number of tanks can be human players sharing the screen. Default matches start with no cash and unlimited Baby Missiles; starting cash and battlefield conditions are configurable.

The catalog includes 33 weapons with the original manual’s names, bundle prices and quantities, plus batteries, parachutes, shields, guidance, fuel, contact triggers and Auto Defense. MIRVs split at their apex, Leap Frogs bounce, rollers follow slopes, napalm flows, dirt weapons bury tanks and riot charges excavate. New procedural terrain, detailed tanks, lighting, debris and synthesized audio provide the visual update. The arcade card is captured from the actual game renderer.

Left/right rotate the turret; up/down adjust power; Shift slows adjustment and Alt changes one unit. Page Up/Down make large power changes. Tab/Shift+Tab cycle weapons; Space/Enter fires. B uses a battery, P toggles parachutes, S selects a shield, E energizes it, G selects guidance, and F toggles fuel movement. T opens Equipment, R confirms retreat, F1 opens help and Escape pauses. All actions also have on-screen controls. Shared header buttons, fullscreen, browser settings and the `scorched-earth-best` record integrate with the arcade.

The original author’s manual and public reverse-engineering notes informed the rules. This is not executable-level emulation: timing, terrain generation, AI, shield capacities and some weapon spreads are reconstructed. Teams, simultaneous modes, dynamic markets and DOS save files are omitted. Detailed references and differences are in `dist/scorched-earth/notes.html`. No original game code, binary or graphical/audio assets are redistributed.

Checks: `node tests/scorched-earth.mjs` covers terrain, all weapons, equipment, economic rules, turn order, wall behavior and complete multi-round CPU matches. `node tests/scorched-earth-ui.mjs` covers shopping, hotseat input, aiming, pause, equipment, retreat, results and records. The shared arcade/fullscreen suites include this game. Speed is selectable from 1× to 16×; automatic 16× fast-forward starts after all human tanks are eliminated and ends at the round results. The next round restores the selected speed. Speed preferences persist in local storage. Switching windows clears held keys without pausing; Pause/Escape remain explicit. Hidden tabs remain subject to browser throttling. UI regression checks include these behaviors and unchanged aiming sensitivity. Rebuild the cover with `node scripts/render-scorched-earth-cover.mjs /path/to/@napi-rs/canvas/index.js`.

Scorched Earth setup offers individual human tank choices with a live preview: battle tank, classic tank, tank destroyer or fixed gun emplacement. Choices persist across rounds and visits. Mobile types share combat stats; emplacements cannot buy/use fuel but still fall with collapsing terrain. CPUs use varied chassis. Tests cover saved selections, hotseat independence, round persistence and fuel restrictions.

Scorched Earth tanks talk: speech bubbles appear on about a third of shots and on every destruction, with a short synthesized chirp. Battlefield & economy offers All tanks, CPU only or Off (saved with other settings). Lines are newly written and use a separate random stream, so chatter never alters battle outcomes; tests verify modes, expiry and identical simulations with talk on or off.

Scorched Earth effects are more realistic: explosions grow fireballs that cool to embers, throw sparks and clods of earth that land on the terrain, and leave drifting, wind-blown smoke plumes and charred crater rims; guns flash and smoke when they fire; blasts briefly light the landscape. Terrain is lit per pixel from the sun's side, with shaded far faces, cave roofs and deeper earth. The sky has a softly glowing sun and volumetric cumulus clouds. All effects live in `art.mjs` with their own randomness, so the game model and simulations are unchanged.

Scorched Earth landscapes now render finer strata, mineral grains, surface snow/soil, exposed crater faces and atmospheric depth across desert, alpine, night and volcanic settings. Terrain holes remain driven by the same destructible world bitmap.

## Mahjong

Play `/mahjong/` for modern Mahjong solitaire. Click or tap two matching free tiles to clear them. A tile is free when nothing rests on it and its left or right side is open. Any two flowers match, as do any two seasons. The game always opens with a layout chooser: Turtle (144 tiles), Pyramid (120) or Fortress (120). If you left a game partway through, the chooser also offers Resume game. New game brings the chooser back. Every deal is built by taking an empty layout apart in free pairs, so it can always be cleared, and Hint follows that solution until you leave it. Shuffle rearranges the remaining tiles into another position that can be cleared. When no matches are left, the game offers a shuffle or undo. Undo also reverses shuffles. Blocked tiles are dimmed (this can be turned off in the New game panel). Keys: H hint, U or Ctrl+Z undo, S shuffle, N new game.

The tiles are drawn in code (`dist/mahjong/tiles.mjs`): ivory faces with jade backs, painted flowers and seasons, a peacock one of bamboo, and Chinese characters set in Noto Serif TC from Google Fonts (only the 28 characters used are downloaded). `dist/mahjong/board.mjs` handles the deal, hover lift, selection glow, matched pairs flying together with a burst, shakes on invalid moves, shuffle flips and the win confetti. Animation is minimal when the system asks for reduced motion. Sound effects are synthesized with Web Audio. There is no pause button: the clock stops on its own while the tab is hidden. A game in progress is saved in the browser and resumes on return. Best times are kept per layout (`mahjong-best-<layout>`), and the arcade card shows games won (`mahjong-wins`).

### Four players

Choose **4 Players** in the New game dialog to play Hong Kong-style Mahjong against three computer players (Lin, Mei and Kai). Pick East round (each player deals once) or Full game (all four wind rounds). Each player holds 13 tiles; on your turn you draw and then discard by picking a tile twice. Win with four sets (Chows are runs of three in a suit; Pungs and Kongs are three or four of a kind) and a pair, or with Thirteen Orphans. When someone discards a tile you can use, buttons offer Mahjong, Kong, Pung or (from the player on your left only) Chow; a win beats a Pung or Kong, which beats a Chow. Concealed and added Kongs, flowers and seasons (bonus tiles, replaced from the back of the wall) and a drawn hand when the wall runs out are all handled. The dealer keeps the deal after winning or a drawn hand.

Scoring is in faan with no minimum: self-drawn, concealed hand, all chows, dragon pung, seat or round wind pung, own flower or season, no bonus tiles, winning on a kong replacement or the last tile (1 each), all pungs and mixed one suit (3), small three dragons (5), pure one suit (7), big three dragons (8), all honors and small four winds (10), and big four winds and thirteen orphans (13, the limit). A hand is worth 2^faan points, capped at 256. A self-drawn win collects that from each player; a win on a discard is paid double by the discarder alone. The computer players choose discards by how far each leaves them from a complete hand and how many useful tiles remain, keep valuable honors, and claim when it brings them closer or scores. **Suggest a discard** (or H) shows their choice for your hand. A match in progress is saved and offered as Resume game.

`node tests/mahjong-table.mjs` checks the four-player rules: winning shapes, faan scoring, claim priority, payments, kongs, dealer rotation, match length and complete computer-played matches.

`node tests/mahjong.mjs` checks the tile set, layouts, free-tile rules, that deals and shuffles are solvable, clicks, hints, undo, restart and saved games. `node scripts/capture-mahjong-art.mjs /path/to/playwright-core` records the cover, icons and arcade preview from the running game in headless Chrome (requires ffmpeg).

## Mahjongg 1998

Play `/mahjongg-1998/` for Mahjongg 1998, the Mahjongg applet Eric Brown and Alla Model wrote for a computer science class in 1998 ([original Java source](https://github.com/ericwb/mahjongg)). Browsers no longer run Java applets, so this is a JavaScript port. It keeps the applet's 144-tile turtle layout, its drawing (64px tiles, levels offset 5px, dark left and bottom edges), its three tile sets (Mahjongg, Foods, Money), and its sounds. Click two matching free tiles to remove them. A tile is free when nothing sits on it and its left or right side is open. Any two seasons match, as do any two flowers. New, Hint and Undo work as before (Undo now goes back more than one pair), and N, H and U are keyboard shortcuts.

Deal offers a random shuffle or the applet's four fixed Distributions, which can always be cleared; Hint follows their stored solution while you stay on it, then falls back to any free pair. Distribution 2 had three slips in the 1998 data (a repeated tile in its solution and two pairs with the wrong faces), which are corrected in `dist/mahjongg-1998/engine.mjs`. The applet's high scores lived on a Purdue socket server; the port saves your best time in the browser under `mahjongg-1998-best-time`. The original tile GIFs for Foods and Money were truncated, so all three sheets ship as PNGs.

`node tests/mahjongg-1998.mjs` checks the layout, free-tile rules, matching, undo, hints, and that each distribution is a full tile set cleared by its stored solution. `node scripts/render-mahjongg-1998-art.mjs /path/to/@napi-rs/canvas/index.js` redraws the cover, icons and arcade preview with the game's own renderer (requires ffmpeg).

## Solitaire

Play `/solitaire/` for Klondike on a felt table. Click the illustrated Draw One or Draw Three button to deal. Click or tap a face-up card, then its destination; double-click or double-tap to send a card to its foundation. Cards and runs can also be dragged with a mouse or a finger. Empty columns accept Kings; foundations build Ace to King by suit. Click stock to draw and an empty stock to recycle. Undo, hints, pause, a running clock, local best score and fullscreen are included. N opens a new-game setup, U undoes, H hints, and P pauses. Sound can be toggled in the shared header. The game uses original code and procedural card artwork. Card sounds are CC0 recordings from Kenney's Casino Audio pack; see `dist/audio-credits.txt`.

`node tests/solitaire.mjs` verifies dealing, legal and illegal moves, foundation order, draw-three recycling, undo, scoring, win detection and 52-card conservation. The shared arcade and fullscreen checks include Solitaire. The arcade cover depicts a representative game state.

## Sudoku

Play `/sudoku/` for classic 9×9 Sudoku. Choose a cell, then a number (choose it again to clear). Turn on Notes, or hold Shift, to pencil in candidates; Fill notes pencils every possible number into the empty cells, and placing a number clears it from the notes in its row, column and box. Repeated numbers always turn red. "Mark wrong numbers" also flags entries that differ from the solution. Undo covers every entry, note and Restart. Hint first points out a wrong entry, then fills the next cell a person could work out and explains why (for example "Using pointing: 7 fits only here in box 5."). Keys: arrows move, 1–9 fill, Shift+1–9 note, N notes, Backspace erase, U or Ctrl/Cmd+Z undo, H hint, F fill notes, P pause. The game autosaves in the browser, and pausing hides the grid and stops the clock.

Every puzzle is generated in the browser, has exactly one solution and rotationally symmetric clues, and is graded by the hardest technique a human-style solver needs. Easy needs only naked and hidden singles. Medium adds locked candidates (pointing and claiming). Hard adds naked pairs and triples and hidden pairs. Expert needs an X-Wing or reasoning beyond the built-in techniques; when no explainable step exists, Hint reveals one cell. Each puzzle has a number: the seed for its generator, so the same level and number always rebuild the same puzzle on any device. Share (next to the number) copies a link such as `?puzzle=hard-1234`, or opens the share sheet on touch devices. "Challenge a friend" in the win dialog shares it with your time. Opening a link greets the player with the shared puzzle, then removes `?puzzle=` from the address bar so the autosave handles reloads. Changing the generator or grader gives every number a different puzzle and breaks old links. The arcade card counts solved puzzles (`sudoku-solved`). Best times per level (`sudoku-best-<level>`) record only hint-free solves.

`node tests/sudoku.mjs` verifies the solver, uniqueness, technique grading, every level's generator, hint correctness (Easy to Hard solve by hints alone), notes, undo, restart, mistakes, saved-game validation and the clock format. With `dist/` served on port 8765 (`cd dist && python3 -m http.server 8765`), `node scripts/render-sudoku-preview.mjs /path/to/playwright-core` records the arcade preview (`dist/previews/sudoku.mp4`) and cover (`dist/sudoku/cover.png`) from the real page. Sounds are synthesized with Web Audio.
