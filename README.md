# ANDESITE — Maze of the Nine Terraces

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Gyokuen01/andesite-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Gyokuen01/andesite-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Entry for the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

You are the surveyor of a drowned stone city. Each terrace is a maze of
raised andesite walls over moss and rain-dark stone. Find the **3 sun-seals**
hidden at the far ends of the corridors to unbar the **golden EXIT gate**,
then step through before the clock embarrasses you. Pale wisps patrol the
charted corridors — a touch costs +5s — and a golden hint thread can be
bought for +3s when the terrace wins.

- **3 terraces** — Moss Steps (21×15), Rain Court (25×17), Sun Crown (29×19) —
  bigger, more wisps, tighter par.
- **Timed and counted run** — live clock against par and your best, step
  counter, seal counter, hint counter, surveyed percentage, star rating.
- **Survey map that fills as you go** — corridors are charted in lantern
  light, with your dotted trail, discovered seals, wisps and the gate star.
- **Keyboard and mouse** — WASD / arrow keys, or click any corridor and the
  surveyor walks the charted route there. H hint, P pause, R restart, M sound.
- **Seeded mazes** — every terrace reproduces from its seed number; restart
  the same seed to beat your time or roll a new maze.
- **Fully offline** — static files under `game/`, no network request, no
  libraries, sound synthesized with WebAudio.

## Play

Serve the `game/` folder with any static server and open `index.html`:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Layout

- `game/index.html`, `game/style.css` — page and HUD
- `game/src/maze.js` — generation (recursive backtracker + braid), BFS routes, seal placement
- `game/src/state.js` — run state, clock, counters, wisps, hint thread
- `game/src/render.js` — canvas board and survey minimap
- `game/src/input.js`, `game/src/audio.js`, `game/src/levels.js`, `game/src/random.js`
- `game/src/main.js` — shell wiring, HUD, screenshot staging
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)
- `screenshots/` — real renders of the game

## License

MIT — see `LICENSE`.
