# Neon Tide Kart Cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/saite0120/neon-tide-kart-cup/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/saite0120/neon-tide-kart-cup/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600)'s "Make the best kart racer game" bounty.

An original browser kart racer on a sunset harbour island: 8 racers, 5 laps,
drift boosts, item crates, a bubble shield, ink slicks, comet comebacks and
one signposted dirt shortcut that trades grip for distance.

## Play

Serve the `game/` folder with any static HTTP server, or from this repo:

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No network requests,
no build step, no sound files — art is Canvas 2D and audio is procedural
WebAudio.

## Controls

- **W / ↑** accelerate, **S / ↓** brake and reverse
- **A D / ← →** steer
- **Shift** (while steering) drift; release for a blue or gold boost
- **Space** use the item in your slot
- **Mouse** hold to steer toward the pointer, right-click uses the item
- **P** pause, **R** restart, **M** mute

## Items

Crates hand out position-weighted items: leaders get Ink Slicks and Bubble
Shields to defend with, trailers get Starfruit Boosts and Comet Surges to
come back with. Boost pads, a dirt shortcut across the lighthouse sweep and
rubber-banded rivals keep every lap contested.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning, palette, roster, item table
- `game/src/track.js` — circuit spline, surfaces, island scenery
- `game/src/karts.js` — kart and driver painting
- `game/src/items.js` — crates, slicks, item icons and slot
- `game/src/race.js` — physics, drift, AI rivals, laps and positions
- `game/src/render.js` — camera scene, HUD, title/countdown/results
- `game/src/audio.js` — procedural engine, skid, effects and music
- `game/src/input.js` — keyboard and mouse driving
- `game/src/main.js` — game loop, camera, screenshot staging
- `main.ts` — hands `game/` and `screenshots/` in with a dossier
- `vendor/makefun-game.ts` — the kit library, unchanged

Screenshots in `screenshots/` are real renders of the game staged through
`?shot=cover|race|items|finish&seed=1`.
