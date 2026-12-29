# Hammer & Hoarfrost

[![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/alovin/makefun-curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/alovin/makefun-curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling game in the browser, built for the
[make.fun curling game competition](https://make.fun/bounty/best-curling-game-20261228-2125).
Four ends against the Coral rival on a top-down sheet: hack, hog lines, the
house with its rings, granite stones with team handles, and two sweepers
riding every sliding stone.

## How to play

- **Mouse** aims — the dotted line predicts the curl, the ghost stone shows
  where it rests, and the gold ring shows where full sweeping carries it.
- **← / →** (or the mouse wheel) set the weight; the gold tick on the meter
  is draw weight to the button.
- **A / D** choose the curl (in-turn, straight, out-turn).
- **Click** releases the stone. While it slides, **hold the mouse or Space
  to sweep**: the brushes polish a trail down the ice and the stone runs
  farther and straighter.
- Stones that stop short of the far hog line without touching another stone
  are hogged and come off. Stones through the back line or out the sides are
  gone too.
- Six stones a side per end, alternating, hammer throws last. The team with
  the stone closest to the button scores one for each of its stones closer
  than the rival's best. Scoring gives up the hammer; a blank end keeps it.
- The rival draws, guards and attempts takeouts, and sweeps its own stones.

Every release is recorded in the match's shot history (end, team, angle,
weight and curl), and the sweep model — how fast the brushes polish the ice,
how fast the polish fades, and how much curl a swept line removes — is tuned
in `game/src/config.js` alongside the sheet geometry and stone physics.

Sound (stone clicks, sweeping, scoring chimes) is synthesised with WebAudio;
there are no assets and no network requests. Best winning margin is kept in
localStorage. Press **R** to restart a match.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Screenshot scenes: `?shot=start`, `?shot=aim`, `?shot=play`, `?shot=end`
(see `shots.json`). The hand-in program is `main.ts` (Node 22, standard
library only): it copies `game/` and `screenshots/` to `/output` and writes
the dossier with the vendored make.fun library in `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page and canvas
- `game/src/config.js` — sheet geometry, physics and palette
- `game/src/world.js` — match state, stone physics, curl, collisions, the
  hog rule, scoring, shot prediction and the rival's shot selection
- `game/src/render.js` — the sheet, house, stones, brush trails, scoreboard
- `game/src/main.js` — input, loop, rival turns, sound
- `game/src/shots.js` — deterministic screenshot scenes staged through the
  real rules

MIT licensed; see `LICENSE`.
