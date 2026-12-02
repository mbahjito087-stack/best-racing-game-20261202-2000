# Senja Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mbahjito087-stack/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mbahjito087-stack/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A 3-lap arcade racer for the make.fun "Make the best racing game" bounty
(`best-racing-game-20261202-2000`). Top-down 2D canvas, plain HTML/CSS/JS,
no libraries, no network requests, no audio files — every sound is
synthesised with WebAudio.

## The race

Seven cars on the grid, you start last. Three laps, first across the line
after lap 3 wins. Two original circuits (Senja Coast: fast and flowing with
a hairpin; Kota Tua Ring: tight and technical) and three original cars with
different top speed, acceleration and grip. Six AI rivals with different
skill and aggression, plus a rubber band that keeps the field close for the
whole race.

- **Corners reward braking early** — the AI brakes for the sharpest bend a
  braking distance ahead, and so should you. Carry too much speed and the
  grass will slow you to less than half pace.
- **Drift boost** — steer hard at speed to slide the tail out; hold the
  drift ~0.8 s to earn a speed boost on the exit.
- **Feel** — countdown lights, speed streaks at full throttle, skid marks,
  off-track sparks, a minimap with live dots, lap/best/last times and your
  position throughout.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Gas |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Enter / Space / click | Start, restart |
| P / Esc | Pause (Esc on the results screen goes back to the title) |
| R | Restart the race |
| M | Mute |
| 1 / 2 | Pick a track on the title screen |

Mouse works on the title screen: click a track card, a car card, then
START RACE.

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

`?seed=N` fixes the scenery and AI wobble. `?shot=start|race|race2|finish`
stages a deterministic screenshot scene (see `shots.json`).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored `vendor/makefun-game.ts` library.

## Files

- `game/index.html` — the page; `game/src/main.js` — boot, loop, screens
- `game/src/config.js` — tuning, tracks, cars, palette
- `game/src/track.js` — Catmull-Rom circuits, arc-length table, corner radius
- `game/src/physics.js` — cars, arcade physics, AI drivers, laps, positions
- `game/src/render.js` — canvas drawing: world, cars, HUD, minimap, panels
- `game/src/audio.js` — synthesised engine, skid, beeps, fanfare
- `game/src/input.js` — keyboard + pointer
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/random.js` — seeded RNG

---

<sub>Entered on [make.fun](https://make.fun/?ref=2behakk4&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
