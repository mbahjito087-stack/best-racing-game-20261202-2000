// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. Screens: title, countdown+race, paused,
// results. No storage, no cookies, no network — the best lap lives only
// for this visit, in memory.
//
// ?seed=N fixes the scenery and AI wobble. ?shot=start|race|race2|finish
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { CARS, COUNTDOWN, LAPS, RIVALS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM, ACTION_LEFT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_RIGHT,
  createInput,
} from './input.js';
import {
  EVENT_BOOST, EVENT_BUMP, EVENT_FINISH, EVENT_LAP, EVENT_OFFTRACK,
  cornerTargetSpeed, createRace, formatTime, kmh, stepRace,
} from './physics.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Selection state, shared by the title screen and the race it starts. */
const selection = { trackIndex: 0, carIndex: 2 };

function buildRace() {
  const random = createRandom(seed);
  return createRace(TRACKS[selection.trackIndex], CARS[selection.carIndex], RIVALS, random);
}

let race = buildRace();

function runShot(name) {
  const scene = stageShot(name, race, selection);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, scene.ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownLight = COUNTDOWN.lights;

  // Debug/testing hook: the playtest reads this, never the DOM text.
  window.__game = {
    get screen() { return screen; },
    get lap() { return race.cars[0].lap; },
    get position() { return race.cars[0].position; },
    get speedKmh() { return kmh(race.cars[0]); },
    get finished() { return race.phase === 'finished'; },
    get trackIndex() { return selection.trackIndex; },
    get carIndex() { return selection.carIndex; },
    get raceTime() { return race.elapsed; },
    get bestLap() { return race.cars[0].bestLap; },
    get phase() { return race.phase; },
    get angle() { return race.cars[0].angle; },
    get lateral() { return race.cars[0].lateral; },
    get progress() { return race.cars[0].progress; },
    get trackLength() { return race.track.length; },
    get bend() { return race.track.cornerAhead(race.cars[0].progress, 200); },
    get targetSpeed() { return cornerTargetSpeed(race.cars[0], race.track); },
    get trackAngleAhead() {
      const probe = { x: 0, y: 0, angle: 0, index: 0 };
      return race.track.pointAt(race.cars[0].progress + 130, probe).angle;
    },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race = buildRace();
    accumulator = 0;
    lastCountdownLight = COUNTDOWN.lights;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Racing on ${TRACKS[selection.trackIndex].name} in the ${CARS[selection.carIndex].name}. ${LAPS} laps.`);
  }

  function toTitle() {
    race = buildRace();
    screen = SCREEN_TITLE;
    announce('Senja Grand Prix. Choose a track and a car, then start the race.');
  }

  function pointerLogical() {
    const pointer = input.pointer();
    if (!pointer) return null;
    const { scale, ox, oy } = renderer.view;
    return { x: (pointer.x * (window.devicePixelRatio || 1) - ox) / scale, y: (pointer.y * (window.devicePixelRatio || 1) - oy) / scale };
  }

  /** Click handling on the title screen: cards pick, the button starts. */
  function handleTitleClick() {
    if (!input.takeClick()) return false;
    const pointer = pointerLogical();
    if (!pointer) return false;
    const layout = renderer.layout;
    for (const card of layout.trackCards) {
      if (pointer.x >= card.x && pointer.x <= card.x + card.w && pointer.y >= card.y && pointer.y <= card.y + card.h) {
        selection.trackIndex = card.index;
        race = buildRace();
        return true;
      }
    }
    for (const card of layout.carCards) {
      if (pointer.x >= card.x && pointer.x <= card.x + card.w && pointer.y >= card.y && pointer.y <= card.y + card.h) {
        selection.carIndex = card.index;
        race = buildRace();
        return true;
      }
    }
    const button = layout.startButton;
    if (pointer.x >= button.x && pointer.x <= button.x + button.w && pointer.y >= button.y && pointer.y <= button.y + button.h) {
      startRace();
      return true;
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_LEFT) {
        selection.trackIndex = (selection.trackIndex + 1) % TRACKS.length;
        race = buildRace();
      } else if (actions & ACTION_RIGHT) {
        selection.carIndex = (selection.carIndex + 1) % CARS.length;
        race = buildRace();
      } else if (actions & ACTION_CONFIRM) {
        if (!handleTitleClick()) startRace();
      }
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      } else if (actions & ACTION_RESTART) toTitle();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART) startRace();
      else if (actions & ACTION_CONFIRM) startRace();
      else if (actions & ACTION_PAUSE) toTitle();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) return;
    const pedals = input.pedals();
    const events = stepRace(race, { steer: input.steer(), gas: pedals.gas, brake: pedals.brake }, STEP);
    if (race.phase === 'countdown') {
      const light = Math.ceil(race.countdown / COUNTDOWN.light);
      if (light !== lastCountdownLight && light > 0) {
        audio.countBeep(false);
        lastCountdownLight = light;
      }
    } else if (events & EVENT_LAP) {
      audio.lapChime();
      const player = race.cars[0];
      announce(`Lap ${Math.min(player.lap, LAPS)} of ${LAPS}. Last lap ${formatTime(player.lapTimes[player.lapTimes.length - 1])}.`);
    }
    if (events & EVENT_FINISH) {
      audio.fanfare();
      screen = SCREEN_OVER;
      const player = race.cars[0];
      announce(`Finished ${player.position === 1 ? 'first' : `in place ${player.position}`} in ${formatTime(player.totalTime)}.`);
    }
    if (events & EVENT_BOOST) announce('Drift boost!');
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_OFFTRACK) announce('Off track — slowing down.');
    if (race.phase === 'racing' && race.countdown <= 0 && lastCountdownLight !== 0) {
      audio.countBeep(true);
      lastCountdownLight = 0;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = race.cars[0];
    audio.update(
      Math.hypot(player.vx, player.vy) / player.topSpeed,
      player.drifting,
      screen === SCREEN_PLAY && race.phase === 'racing',
    );
    const ui = {
      trackIndex: selection.trackIndex,
      carIndex: selection.carIndex,
      pointer: pointerLogical(),
      countdown: race.phase === 'countdown' ? race.countdown : null,
      muted: audio.isMuted(),
    };
    renderer.draw(race, screen, ui);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Senja Grand Prix. Choose a track and a car, then start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
