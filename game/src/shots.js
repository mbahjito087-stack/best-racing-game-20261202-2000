// The screenshot scenes behind ?shot=start|race|race2|finish. Each one plays
// the real rules forward from a fresh race for a fixed number of steps, with
// an autopilot driving the player's car the way the AI drives (same racing
// line, same braking), so the frame is what a real race looks like and the
// same seed always gives the same frame.
import { CARS, LAPS, RIVALS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createRace, stepRace } from './physics.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/**
 * Drive the player's car with the AI's brain: full throttle, steer toward a
 * point up the racing line, brake for the corner ahead. It is the same code
 * path the rivals use, so the staged race is a genuine one.
 */
function autopilotInput(race) {
  const car = race.cars[0];
  const track = race.track;
  const speed = Math.hypot(car.vx, car.vy);
  const probe = { x: 0, y: 0, angle: 0, index: 0 };
  const ahead = track.pointAt(car.progress + 100 + speed * 0.3, probe);
  const nx = -Math.sin(ahead.angle);
  const ny = Math.cos(ahead.angle);
  const tx = ahead.x + nx * car.lineOffset;
  const ty = ahead.y + ny * car.lineOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // Pure pursuit plus a lateral pull back to the racing line (see driveAi).
  const lineErr = car.lateral - car.lineOffset;
  const steer = Math.max(-1, Math.min(1, diff * 2.4 - lineErr * 0.015));
  // A touch off the pace on purpose: the staged player fights mid-pack, so
  // the frame shows a race, not a lonely leader. Corner speed from the
  // sharpest bend ahead, the same rule the AI drives by.
  let target = car.topSpeed * 1.0;
  const radius = track.minRadiusAhead(car.progress, 120 + speed * 0.45);
  if (Number.isFinite(radius)) {
    const cornerSpeed = (car.steerRate * radius) / (1 + car.steerRate * 0.38 * radius / car.topSpeed);
    target = Math.min(target, Math.max(110, cornerSpeed * 0.92));
  }
  const speedNow = Math.hypot(car.vx, car.vy);
  return { steer, gas: speedNow < target, brake: speedNow > target * 1.06 };
}

/** Run the race forward `seconds` of racing with the autopilot at the wheel. */
function playForward(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === 'finished') break;
    stepRace(race, autopilotInput(race), STEP);
  }
}

/**
 * Run until `ready` is true (checked after each step) or `maxSeconds` pass.
 * Used for the cover: the player has just crossed the line into the final
 * lap, the checkered line is in frame and the rivals are right behind.
 */
function playUntil(race, ready, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === 'finished') break;
    stepRace(race, autopilotInput(race), STEP);
    if (ready(race)) break;
  }
}

/**
 * Set the race to the named scene and return the screen and UI to draw over
 * it. start: the title over the parked grid. race: mid-race, lap 2, in a
 * pack through the corners. race2: the second circuit, mid-pack battle.
 * finish: the results panel after a full 3-lap race.
 */
export function stageShot(name, race, selection) {
  const ui = {
    trackIndex: selection.trackIndex,
    carIndex: selection.carIndex,
    pointer: null,
    countdown: null,
    muted: false,
  };
  if (name === 'race2') {
    const fresh = createRace(TRACKS[1], CARS[0], RIVALS, createRandom(7));
    // Swap the staged race in place so the caller keeps drawing the same object.
    Object.keys(race).forEach((key) => delete race[key]);
    Object.assign(race, fresh);
    playUntil(race, (r) => r.cars[0].lap === 3 && r.cars[0].progress > 120 && r.cars[0].progress < 500, 120);
    return { screen: SCREEN_PLAY, ui: { ...ui, trackIndex: 1, carIndex: 0 } };
  }
  if (name === 'finish') {
    // A full race at autopilot pace: the player finishes mid-field, so the
    // results table shows a real spread of times.
    playForward(race, 400);
    if (race.phase !== 'finished') {
      // The autopilot is quick; a slow field still finishes inside the cap.
      playForward(race, 200);
    }
    return { screen: SCREEN_OVER, ui };
  }
  if (name === 'race') {
    // The final lap, just past the line: the checkered finish is in frame,
    // the pack is right behind the player, LAP 3/3 and FINAL LAP show.
    playUntil(race, (r) => r.cars[0].lap === 3 && r.cars[0].progress > 120 && r.cars[0].progress < 500, 120);
    return { screen: SCREEN_PLAY, ui };
  }
  // Default: the title screen over the parked grid.
  return { screen: SCREEN_TITLE, ui };
}

export { LAPS };
