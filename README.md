# STARFALL EXPEDITION — Survey of the Shattered Belt

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tkebun47/best-space-exploration-game-20261204-1200-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tkebun47/best-space-exploration-game-20261204-1200-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![built with make.fun](https://make.fun/badge/built-with)](https://make.fun/r/85mwn9zn)

An original 2D space exploration game built for the
[make.fun best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).
You are the survey pilot of the Shattered Belt: fly out from Haven Station,
scan all eight sites — a lava desert, an ice moon, a derelict colony ship, a
gas giant, a wrecked asteroid belt, a humming anomaly, a volcanic world and a
ringed ocean world — and log every discovery before your fuel runs out. Solar
flares force you to shelter near a planet, asteroids punish careless flying,
and every scan costs fuel, so the route you choose is the game.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). No build step, no network requests, no assets — plain
static files plus synthesised WebAudio sound.

- **WASD / arrows** — thrust and steer (Newtonian drift: the ship keeps moving).
- **Mouse** — click a planet to fly to it, or click empty space to set a nav target.
- **E** — scan a site in range (hold E near Haven Station to dock and refuel).
- **P** — pause. **R** — restart the survey. **M** — mute.
- Fuel drains with thrust and per scan; minerals are the score. Hull 0 or an
  empty tank adrift means the run is over. Survey all 8 sites to complete the
  mission — the end screen shows your time, fuel left, minerals and discoveries.

## Structure

- `game/src/config.js` — tuning, palette, the eight sites, asteroid fields
- `game/src/random.js` — seeded random (deterministic runs with ?seed=N)
- `game/src/ship.js` — survey-ship physics and nav-target steering
- `game/src/world.js` — rules: scanning, fuel/hull, flares, rocks, log, endings
- `game/src/render.js` — canvas drawing: starfield, nebulae, planets, ship
- `game/src/hud.js` — HUD bar, discovery log, toasts, title/pause/end panels
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised thrust, scan, discovery and flare sounds
- `game/src/shots.js` — deterministic screenshot presets (?shot=start|play|discovery|end)
- `game/src/main.js` — loop and state machine

`main.ts` hands the game in with the vendored make.fun library
(`vendor/makefun-game.ts`, unchanged from the kit).
