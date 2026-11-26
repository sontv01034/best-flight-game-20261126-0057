# Ridge Runner — Alpine Air Rally

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/sontv01034/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/sontv01034/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A 3D flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057).
Fly the Kestrel bush plane down an alpine valley, thread nine glowing rings,
watch the fuel gauge, and bring her home onto the mountain airstrip.

## Play

Serve `game/` with any static server — no build step, no network:

```sh
node serve.ts
# open http://localhost:8080
```

Keyboard and mouse: arrows or WASD (or the mouse, like a stick) bank and
pitch, Shift/Ctrl work the throttle, P pauses, R restarts, M mutes.

## Modes

- **Ring Run** — thread all 9 rings, then land on the airstrip. Rings refuel
  you (+22); run dry and the engine quits. Score: rings, landing, fuel and
  time bonuses.
- **Free Flight** — no rings, no fuel drain. Fly anywhere; score is distance.

## The game

- Procedural alpine valley: ridged mountains, a lake, pine forest, boulders,
  drifting clouds, and a lit mountain airstrip with a windsock and hangar.
- Chase camera with speed feel, screen shake on impact, and a lit HUD:
  compass strip, speed and altitude tapes, attitude indicator, throttle and
  fuel bars, a reticle, and an arrow to the next ring.
- Synthesised sound (WebAudio, no files): engine drone, wind, ring chimes,
  landing thud, crash burst.
- Original art and code throughout; three.js is vendored under
  `game/vendor/` as a minified module.

## Layout

- `game/index.html` — page, import map, title/pause/end panels
- `game/src/main.js` — boot, game loop, screens
- `game/src/flight.js` — flight model, rings, fuel, landings, crashes
- `game/src/terrain.js` — valley, lake, forest, airstrip, clouds
- `game/src/plane.js` — the Kestrel, built from primitives
- `game/src/rings.js` — the ring course
- `game/src/hud.js` — compass, tapes, attitude indicator, bars
- `game/src/input.js` — keyboard, mouse stick, screenshot autopilot
- `game/src/audio.js` — synthesised engine, wind and chimes
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=`)
- `game/src/config.js`, `game/src/random.js` — tuning, seeded noise
- `main.ts` — the make.fun entrypoint (copies `game/` + `screenshots/`,
  writes `dossier.json`)

## License

MIT — see [LICENSE](LICENSE).
