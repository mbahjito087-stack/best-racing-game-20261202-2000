// The race itself: cars, arcade physics, AI drivers, laps and positions.
// No drawing and no browser in here — step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sounds,
// announcements) without the world knowing about screens.
import { AI_COUNT, CAR, COUNTDOWN, KMH, LAPS, STEP, TRACK_HALF } from './config.js';
import { buildTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_OFFTRACK = 4;
export const EVENT_BOOST = 8;
export const EVENT_BUMP = 16;

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** One car on the grid: physics state plus race state. */
function makeCar(def, isPlayer) {
  return {
    name: def.name,
    color: def.color,
    dark: def.dark,
    shape: def.shape,
    isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    topSpeed: def.topSpeed,
    accel: def.accel,
    grip: def.grip,
    steerRate: def.steer,
    skill: def.skill ?? 1,
    aggression: def.aggression ?? 0.5,
    lineOffset: 0,
    steer: 0, gas: false, brake: false,
    progress: 0, lap: 1, lateral: 0, offTrack: false,
    drifting: false, driftTime: 0, boostTime: 0,
    lapStart: 0, lapTimes: [], bestLap: 0, totalTime: 0,
    finished: false, finishTime: 0, position: 1,
    lastIndex: 0, bumpCool: 0,
  };
}

export function createRace(trackDef, carDef, rivalDefs, random) {
  const track = buildTrack(trackDef);
  const cars = [makeCar({ ...carDef, skill: 1, aggression: 0.5 }, true)];
  for (const rival of rivalDefs) {
    cars.push(makeCar({
      name: rival.name, color: rival.color, dark: rival.dark, shape: rival.shape,
      topSpeed: 470 + rival.skill * 70, accel: 400 + rival.skill * 90,
      grip: 5.6 + rival.skill * 1.1, steer: 2.5 + rival.skill * 0.2,
      skill: rival.skill, aggression: rival.aggression,
    }, false));
  }
  // Grid: two columns behind the start line, player at the back — overtaking
  // is the first thing the race asks for. The fastest rival starts on pole.
  const order = cars.slice(1).sort((a, b) => b.skill - a.skill);
  const grid = [...order, cars[0]];
  const probe = { x: 0, y: 0, angle: 0, index: 0 };
  grid.forEach((car, slot) => {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const at = track.pointAt(-46 - row * 56, probe);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    car.x = at.x + nx * side * 26;
    car.y = at.y + ny * side * 26;
    car.angle = at.angle;
    car.progress = -46 - row * 56;
    car.lastIndex = at.index;
    car.lineOffset = (random() - 0.5) * 40;
  });

  // Scenery: trees and rocks scattered off the asphalt, seeded so the same
  // track always looks the same.
  const scenery = [];
  const bounds = track.bounds;
  for (let i = 0; i < 90; i += 1) {
    const x = bounds.minX - 120 + random() * (bounds.maxX - bounds.minX + 240);
    const y = bounds.minY - 120 + random() * (bounds.maxY - bounds.minY + 240);
    const near = track.nearestIndex(x, y);
    if (near.dist < TRACK_HALF + 55) continue;
    scenery.push({ x, y, kind: random() < 0.7 ? 'tree' : 'rock', size: 10 + random() * 14 });
  }

  const state = {
    track, cars, scenery,
    elapsed: 0, countdown: COUNTDOWN.light * COUNTDOWN.lights,
    phase: 'countdown', // countdown | racing | finished
    message: '', messageTime: 0,
    skid: [], sparks: [],
    raceOver: false,
  };
  return state;
}

/** Drive one AI car: chase a point up its racing line, brake early for corners. */
function driveAi(car, state, dt) {
  const track = state.track;
  const speed = Math.hypot(car.vx, car.vy);
  // Look about half a second ahead for the point to chase on the line.
  const look = 100 + speed * 0.3 + car.aggression * 30;
  const probe = { x: 0, y: 0, angle: 0, index: 0 };
  const ahead = track.pointAt(car.progress + look, probe);
  const nx = -Math.sin(ahead.angle);
  const ny = Math.cos(ahead.angle);
  const tx = ahead.x + nx * car.lineOffset;
  const ty = ahead.y + ny * car.lineOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  // Pure pursuit alone converges slowly from the edge of the road: a car
  // pushed out to the kerb aims at a far point and takes seconds to come
  // back, dipping off the asphalt meanwhile. A lateral term pulls it back
  // to its line promptly; the pursuit term still steers it around corners.
  const lineErr = car.lateral - car.lineOffset;
  car.steer = clamp(angleDiff(want, car.angle) * 2.4 - lineErr * 0.015, -1, 1);

  // Corner speed: the sharpest bend a braking distance ahead sets the target.
  // A car turning at rate w can hold a corner of radius R at v = w*R, and its
  // own turn rate falls with speed, so v = steer*R / (1 + steer*0.38*R/top).
  const radius = track.minRadiusAhead(car.progress, 120 + speed * 0.45);
  let target = car.topSpeed * car.skill;
  // Rubber band on the straight-line pace only: a trailing car catches up on
  // the straights, never by out-braking itself into a corner.
  const player = state.cars[0];
  const gap = car.progress - player.progress + (car.lap - player.lap) * track.length;
  if (gap < -450) target *= 1.07;
  else if (gap > 450) target *= 0.94;
  if (Number.isFinite(radius)) {
    const cornerSpeed = (car.steerRate * radius) / (1 + car.steerRate * 0.38 * radius / car.topSpeed);
    target = Math.min(target, Math.max(110, cornerSpeed * 0.92));
  }
  const speedNow = Math.hypot(car.vx, car.vy);
  car.gas = speedNow < target;
  car.brake = speedNow > target * 1.06;
}

/** One car's physics for one step. */
function stepCar(car, dt) {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let fwd = car.vx * cos + car.vy * sin;
  let lat = -car.vx * sin + car.vy * cos;

  const top = car.topSpeed + (car.boostTime > 0 ? CAR.boostSpeed : 0);
  if (car.gas && fwd < top) fwd += car.accel * dt;
  if (car.brake) {
    if (fwd > 30) fwd -= CAR.brake * dt;
    else if (car.isPlayer) fwd = Math.max(-CAR.reverseTop, fwd - car.accel * 0.55 * dt);
  }
  fwd -= fwd * CAR.drag * dt;
  // Off the asphalt the grass grabs: the car is pulled down toward a much
  // lower top speed instead of just losing a little drag.
  const speedCap = car.offTrack ? top * CAR.offTrackSpeed : top;
  if (car.offTrack) fwd -= fwd * 0.9 * dt;
  if (fwd > speedCap) fwd = Math.max(speedCap, fwd - 520 * dt);
  if (fwd < -CAR.reverseTop) fwd = -CAR.reverseTop;

  // Steering bites less the faster the car goes.
  const authority = clamp(fwd / 130, -1, 1) * (1 - Math.min(1, Math.abs(fwd) / top) * 0.38);
  car.angle += car.steer * car.steerRate * authority * dt;

  const hardSteer = Math.abs(car.steer) > 0.72 && Math.abs(fwd) > 280;
  // Only the player drifts: a hard wheel at speed makes the tail step out and
  // charges a boost. Rivals keep full grip so they hold their line instead
  // of sliding off the asphalt in every corner.
  const grip = car.offTrack ? CAR.gripOff : hardSteer && car.isPlayer ? CAR.gripDrift : car.grip;
  lat *= Math.exp(-grip * dt);
  const cos2 = Math.cos(car.angle);
  const sin2 = Math.sin(car.angle);
  car.vx = cos2 * fwd - sin2 * lat;
  car.vy = sin2 * fwd + cos2 * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const wasDrifting = car.drifting;
  // Drift and its boost are the player's tools: the tail steps out, the
  // meter charges, a boost follows. Rivals never drift-boost out of corners.
  car.drifting = car.isPlayer && hardSteer && Math.abs(lat) > 55;
  if (car.drifting) {
    car.driftTime += dt;
    if (car.driftTime >= CAR.driftBoostTime && car.boostTime <= 0) {
      car.boostTime = CAR.boostTime;
      car.driftTime = 0;
      return EVENT_BOOST;
    }
  } else {
    car.driftTime = 0;
  }
  if (car.boostTime > 0) car.boostTime -= dt;
  if (car.bumpCool > 0) car.bumpCool -= dt;
  return wasDrifting !== car.drifting && car.drifting ? 0 : 0;
}

/** Push two overlapping cars apart and trade a little speed. */
function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.radius * 2 - 2;
  if (dist === 0 || dist >= min) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (min - dist) / 2 + 1.5;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.4;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
  }
  return true;
}

function rankKey(car, length) {
  if (car.finished) return 1e12 - car.finishTime;
  return (car.lap - 1) * length + car.progress;
}

/**
 * Advance the race one step. `input` is the player's { steer, gas, brake }.
 * Returns event flags for the lap line, the finish, off-track scraping, a
 * drift boost and car contact.
 */
export function stepRace(state, input, dt) {
  let events = 0;
  const track = state.track;
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.message = 'GO!';
      state.messageTime = 1.0;
    }
    return events;
  }
  if (state.phase === 'finished') return events;
  state.elapsed += dt;
  if (state.messageTime > 0) state.messageTime -= dt;

  const player = state.cars[0];
  player.steer = input.steer;
  player.gas = input.gas;
  player.brake = input.brake;
  for (const car of state.cars) {
    if (!car.isPlayer && !car.finished) driveAi(car, state, dt);
    if (car.finished) {
      car.gas = true;
      car.brake = false;
      car.steer *= 0.9;
    }
    const boostEvent = stepCar(car, dt);
    if (car.isPlayer) events |= boostEvent;

    // Where the car is on the track, and whether it is on the asphalt.
    const near = track.nearestIndex(car.x, car.y);
    let delta = near.index - car.lastIndex;
    const half = track.count / 2;
    if (delta > half) delta -= track.count;
    if (delta < -half) delta += track.count;
    car.lastIndex = near.index;
    car.progress += delta * (track.length / track.count);
    const probe = { x: 0, y: 0, angle: 0, index: 0 };
    track.pointAt(near.index * (track.length / track.count), probe);
    const side = (car.x - probe.x) * -Math.sin(probe.angle) + (car.y - probe.y) * Math.cos(probe.angle);
    car.lateral = side;
    const wasOff = car.offTrack;
    car.offTrack = near.dist > track.half - 4;
    if (car.isPlayer && car.offTrack && !wasOff) events |= EVENT_OFFTRACK;

    // Lap line: progress wraps at the track length.
    if (car.progress >= track.length) {
      car.progress -= track.length;
      const lapTime = state.elapsed - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = state.elapsed;
      car.lap += 1;
      if (car.isPlayer) events |= EVENT_LAP;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.elapsed;
        car.totalTime = state.elapsed;
        if (car.isPlayer) {
          events |= EVENT_FINISH;
          state.phase = 'finished';
          state.raceOver = true;
        }
      } else if (car.isPlayer && car.lap === LAPS) {
        state.message = 'FINAL LAP';
        state.messageTime = 2.0;
      }
    }
  }

  // Car-to-car contact.
  for (let i = 0; i < state.cars.length; i += 1) {
    for (let j = i + 1; j < state.cars.length; j += 1) {
      if (collide(state.cars[i], state.cars[j])) {
        if ((state.cars[i].isPlayer || state.cars[j].isPlayer) && player.bumpCool <= 0) {
          player.bumpCool = 0.4;
          events |= EVENT_BUMP;
        }
      }
    }
  }

  // Positions: finished cars by finish time, the rest by distance covered.
  const ranked = state.cars.slice().sort((a, b) => rankKey(b, track.length) - rankKey(a, track.length));
  ranked.forEach((car, index) => { car.position = index + 1; });

  // Skid marks and sparks, capped so the arrays never grow.
  for (const car of state.cars) {
    if (car.drifting && Math.hypot(car.vx, car.vy) > 200) {
      state.skid.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
      if (state.skid.length > 260) state.skid.splice(0, state.skid.length - 260);
    }
    if (car.offTrack && Math.hypot(car.vx, car.vy) > 150 && car.isPlayer) {
      for (let k = 0; k < 2; k += 1) {
        state.sparks.push({
          x: car.x + (Math.random() - 0.5) * 20, y: car.y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.5,
        });
      }
      if (state.sparks.length > 140) state.sparks.splice(0, state.sparks.length - 140);
    }
  }
  for (const mark of state.skid) mark.life -= dt / 9;
  state.skid = state.skid.filter((mark) => mark.life > 0);
  for (const spark of state.sparks) {
    spark.life -= dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
  }
  state.sparks = state.sparks.filter((spark) => spark.life > 0);
  return events;
}

/** Speed in km/h, for the HUD. */
export function kmh(car) {
  return Math.round(Math.hypot(car.vx, car.vy) * KMH);
}

/** The corner speed a car should aim for, from the sharpest bend ahead — the same rule the AI drives by. */
export function cornerTargetSpeed(car, track) {
  const speed = Math.hypot(car.vx, car.vy);
  const radius = track.minRadiusAhead(car.progress, 120 + speed * 0.45);
  let target = car.topSpeed;
  if (Number.isFinite(radius)) {
    const cornerSpeed = (car.steerRate * radius) / (1 + car.steerRate * 0.38 * radius / car.topSpeed);
    target = Math.min(target, Math.max(110, cornerSpeed * 0.92));
  }
  return target;
}

/** "1:24.300" from seconds, or "--:--.---" when there is none yet. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0 || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const secs = seconds - minutes * 60;
  const whole = Math.floor(secs);
  const ms = Math.floor((secs - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export { STEP };
