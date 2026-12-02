// Drawing only: the race state and the current screen in, pixels out. The
// camera follows the player car; the HUD lives in a fixed 1280x720 logical
// space on top. Flat shapes and canvas text — no images, no fonts to load.
import { CARS, FONT, LAPS, PALETTE, TRACKS, TRACK_HALF, VIEW } from './config.js';
import { formatTime, kmh } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

/** Title-screen layout, in logical 1280x720 pixels; main.js reads it for clicks. */
function titleLayout() {
  const trackCards = TRACKS.map((track, index) => ({
    x: 180 + index * 470, y: 238, w: 440, h: 108, index,
  }));
  const carCards = CARS.map((car, index) => ({
    x: 180 + index * 313, y: 396, w: 293, h: 150, index,
  }));
  return {
    trackCards,
    carCards,
    startButton: { x: 490, y: 576, w: 300, h: 56 },
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0 };
  const fonts = new Map();
  // Grass texture and sand patches, seeded once so the scenery never shimmers.
  const grassBlobs = [];
  const sandBlobs = [];
  {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 170; i += 1) {
      grassBlobs.push({ x: rnd() * 2600, y: rnd() * 2000, r: 10 + rnd() * 30, light: rnd() < 0.5 });
    }
    for (let i = 0; i < 10; i += 1) {
      sandBlobs.push({ x: rnd() * 2600, y: rnd() * 2000, r: 25 + rnd() * 25 });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.ox = (canvas.width - VIEW.width * view.scale) / 2;
    view.oy = (canvas.height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  /** Camera: player car centred, a little lookahead along its velocity. */
  function cameraFor(state) {
    const player = state.cars[0];
    const speed = Math.hypot(player.vx, player.vy);
    const look = Math.min(70, speed * 0.12);
    let cx = player.x + (speed > 10 ? (player.vx / speed) * look : 0);
    let cy = player.y + (speed > 10 ? (player.vy / speed) * look : 0);
    if (player.offTrack) {
      cx += (Math.random() - 0.5) * 5;
      cy += (Math.random() - 0.5) * 5;
    }
    return { x: cx, y: cy };
  }

  function drawWorld(state) {
    const track = state.track;
    const cam = cameraFor(state);
    context.setTransform(view.scale, 0, 0, view.scale,
      view.ox + VIEW.width * view.scale / 2 - cam.x * view.scale,
      view.oy + VIEW.height * view.scale / 2 - cam.y * view.scale);
    // Grass, with soft patches.
    context.fillStyle = PALETTE.grass;
    context.fillRect(cam.x - 900, cam.y - 600, 1800, 1200);
    for (const blob of grassBlobs) {
      if (Math.abs(blob.x - cam.x) > 900 || Math.abs(blob.y - cam.y) > 600) continue;
      context.fillStyle = blob.light ? PALETTE.grassLight : PALETTE.grassDark;
      context.beginPath();
      context.arc(blob.x, blob.y, blob.r, 0, Math.PI * 2);
      context.fill();
    }
    // Sand patches, kept clear of the asphalt.
    for (const blob of sandBlobs) {
      if (Math.abs(blob.x - cam.x) > 900 || Math.abs(blob.y - cam.y) > 600) continue;
      if (track.nearestIndex(blob.x, blob.y).dist < TRACK_HALF + blob.r + 20) continue;
      context.fillStyle = PALETTE.sand;
      context.beginPath();
      context.arc(blob.x, blob.y, blob.r, 0, Math.PI * 2);
      context.fill();
    }
    // Scenery: trees (canopy + trunk shadow) and rocks.
    for (const item of state.scenery) {
      if (Math.abs(item.x - cam.x) > 900 || Math.abs(item.y - cam.y) > 600) continue;
      if (item.kind === 'tree') {
        context.fillStyle = '#1d4d24';
        context.beginPath();
        context.arc(item.x + 3, item.y + 4, item.size, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#3f8f46';
        context.beginPath();
        context.arc(item.x, item.y, item.size * 0.9, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#6abe6f';
        context.beginPath();
        context.arc(item.x - item.size * 0.25, item.y - item.size * 0.25, item.size * 0.4, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = '#7a7f88';
        context.beginPath();
        context.arc(item.x, item.y, item.size * 0.7, 0, Math.PI * 2);
        context.fill();
      }
    }

    // The track itself: white edge, asphalt, dashed centre line.
    const xs = track.xs;
    const ys = track.ys;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(xs[0], ys[0]);
    for (let i = 1; i < track.count; i += 1) context.lineTo(xs[i], ys[i]);
    context.closePath();
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = TRACK_HALF * 2 + 8;
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF * 2;
    context.stroke();
    context.setLineDash([26, 30]);
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.globalAlpha = 0.55;
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;

    // Start/finish: a checkered band across the asphalt at the line.
    const start = { x: 0, y: 0, angle: 0, index: 0 };
    track.pointAt(0, start);
    const nx = -Math.sin(start.angle);
    const ny = Math.cos(start.angle);
    const tx = Math.cos(start.angle);
    const ty = Math.sin(start.angle);
    const cell = 9;
    for (let row = -3; row < 3; row += 1) {
      for (let col = -TRACK_HALF; col < TRACK_HALF; col += cell) {
        const even = ((row + Math.floor(col / cell)) % 2 + 2) % 2 === 0;
        context.fillStyle = even ? '#f2f2f2' : '#16181d';
        const cx = start.x + nx * (col + cell / 2) + tx * row * cell;
        const cy = start.y + ny * (col + cell / 2) + ty * row * cell;
        context.save();
        context.translate(cx, cy);
        context.rotate(start.angle);
        context.fillRect(-cell / 2, -cell / 2, cell, cell);
        context.restore();
      }
    }

    // Skid marks, fading.
    for (const mark of state.skid) {
      context.save();
      context.translate(mark.x, mark.y);
      context.rotate(mark.angle);
      context.globalAlpha = Math.max(0, mark.life) * 0.5;
      context.fillStyle = '#14161a';
      context.fillRect(-14, -9, 28, 4);
      context.fillRect(-14, 5, 28, 4);
      context.restore();
    }
    context.globalAlpha = 1;

    // Cars, slowest first so the leaders paint on top.
    const ordered = state.cars.slice().sort((a, b) => a.position - b.position).reverse();
    for (const car of ordered) drawCar(car);
    // Sparks.
    for (const spark of state.sparks) {
      context.globalAlpha = Math.max(0, spark.life * 2);
      context.fillStyle = PALETTE.spark;
      context.fillRect(spark.x - 2, spark.y - 2, 4, 4);
    }
    context.globalAlpha = 1;
  }

  function drawCar(car) {
    const speed = Math.hypot(car.vx, car.vy);
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Drift smoke from the rear wheels.
    if (car.drifting && speed > 200) {
      context.fillStyle = PALETTE.smoke;
      context.beginPath();
      context.arc(-14, -10, 7 + Math.random() * 4, 0, Math.PI * 2);
      context.arc(-14, 10, 7 + Math.random() * 4, 0, Math.PI * 2);
      context.fill();
    }
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    roundRect(-19 + 2, -10 + 3, 40, 22, 6);
    context.fill();
    // Wheels.
    context.fillStyle = '#14161a';
    context.fillRect(-13, -12, 10, 5);
    context.fillRect(-13, 7, 10, 5);
    context.fillRect(8, -12, 10, 5);
    context.fillRect(8, 7, 10, 5);
    // Body by silhouette.
    context.fillStyle = car.color;
    context.beginPath();
    if (car.shape === 'dart') {
      context.moveTo(21, 0);
      context.lineTo(10, -10);
      context.lineTo(-16, -10);
      context.lineTo(-19, -6);
      context.lineTo(-19, 6);
      context.lineTo(-16, 10);
      context.lineTo(10, 10);
    } else if (car.shape === 'wide') {
      context.moveTo(18, -4);
      context.lineTo(14, -11);
      context.lineTo(-14, -11);
      context.lineTo(-18, -7);
      context.lineTo(-18, 7);
      context.lineTo(-14, 11);
      context.lineTo(14, 11);
      context.lineTo(18, 4);
    } else {
      context.moveTo(23, 0);
      context.lineTo(16, -8);
      context.lineTo(-12, -9);
      context.lineTo(-18, -5);
      context.lineTo(-18, 5);
      context.lineTo(-12, 9);
      context.lineTo(16, 8);
    }
    context.closePath();
    context.fill();
    // Nose stripe and cabin.
    context.fillStyle = car.dark;
    context.fillRect(-2, -6, 12, 12);
    context.fillStyle = '#20242c';
    roundRect(-8, -6, 12, 12, 3);
    context.fill();
    // Spoiler.
    context.fillStyle = car.dark;
    context.fillRect(-21, -11, 4, 22);
    // Brake lights flare when braking; boost flames when boosting.
    if (car.brake) {
      context.fillStyle = '#ff2d2d';
      context.fillRect(-22, -8, 3, 5);
      context.fillRect(-22, 3, 3, 5);
    }
    if (car.boostTime > 0) {
      context.fillStyle = '#ff9f1c';
      context.beginPath();
      context.moveTo(-21, -6);
      context.lineTo(-30 - Math.random() * 8, 0);
      context.lineTo(-21, 6);
      context.closePath();
      context.fill();
    }
    context.restore();
    // Player marker and name tag, unrotated.
    if (car.isPlayer) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(car.x, car.y - 30);
      context.lineTo(car.x - 7, car.y - 42);
      context.lineTo(car.x + 7, car.y - 42);
      context.closePath();
      context.fill();
      text('YOU', car.x, car.y - 46, 13, PALETTE.gold, 'center', true);
    }
  }

  function drawHud(state, screen, ui) {
    const player = state.cars[0];
    context.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    // Speed streaks at the screen edges when flat out.
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > 380 && screen === SCREEN_PLAY) {
      context.globalAlpha = Math.min(0.35, (speed - 380) / 600);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const y = ((performance.now() / 3 + i * 137) % 760) - 20;
        context.beginPath();
        context.moveTo(6, y);
        context.lineTo(6, y + 46);
        context.moveTo(VIEW.width - 6, 720 - y);
        context.lineTo(VIEW.width - 6, 720 - y - 46);
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    // Top-left: lap, race time, best and last lap.
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 24, 52, 34, PALETTE.text, 'left', true);
    text(`TIME ${formatTime(state.elapsed)}`, 24, 82, 18, PALETTE.muted, 'left');
    text(`BEST ${formatTime(player.bestLap)}`, 24, 106, 18, PALETTE.muted, 'left');
    if (player.lapTimes.length > 0) {
      text(`LAST ${formatTime(player.lapTimes[player.lapTimes.length - 1])}`, 24, 130, 18, PALETTE.muted, 'left');
    }
    // Top-centre: race position.
    text(ORDINALS[player.position - 1] || `${player.position}th`, VIEW.width / 2, 58, 44, PALETTE.gold, 'center', true);
    text(`of ${state.cars.length}`, VIEW.width / 2, 84, 16, PALETTE.muted, 'center');
    // Top-right: speed.
    text(`${kmh(player)}`, VIEW.width - 24, 58, 44, PALETTE.text, 'right', true);
    text('km/h', VIEW.width - 24, 84, 16, PALETTE.muted, 'right');
    // Boost meter under the speed.
    const boostFill = player.boostTime > 0 ? 1 : Math.min(1, player.driftTime / 0.8);
    context.fillStyle = 'rgba(16, 24, 38, 0.8)';
    roundRect(VIEW.width - 184, 96, 160, 12, 6);
    context.fill();
    context.fillStyle = player.boostTime > 0 ? '#ff9f1c' : PALETTE.gold;
    if (boostFill > 0) {
      roundRect(VIEW.width - 184, 96, 160 * boostFill, 12, 6);
      context.fill();
    }
    text(player.boostTime > 0 ? 'BOOST!' : 'DRIFT BOOST', VIEW.width - 24, 128, 13, PALETTE.muted, 'right', true);
    // Off-track warning.
    if (player.offTrack && screen === SCREEN_PLAY) {
      const blink = Math.floor(performance.now() / 250) % 2 === 0;
      if (blink) text('OFF TRACK — SLOWING', VIEW.width / 2, 150, 22, PALETTE.red, 'center', true);
    }
    // Centre message (GO!, FINAL LAP).
    if (state.messageTime > 0 && state.message) {
      context.globalAlpha = Math.min(1, state.messageTime);
      text(state.message, VIEW.width / 2, 250, 54, PALETTE.gold, 'center', true);
      context.globalAlpha = 1;
    }
    // Countdown lights.
    if (ui.countdown !== null && ui.countdown !== undefined) {
      const lit = 3 - Math.floor(ui.countdown / 0.75);
      for (let i = 0; i < 3; i += 1) {
        context.fillStyle = i < lit ? '#ff3b30' : '#3a3f47';
        context.beginPath();
        context.arc(VIEW.width / 2 - 56 + i * 56, 300, 24, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#0d1420';
        context.lineWidth = 3;
        context.stroke();
      }
      text('GET READY', VIEW.width / 2, 350, 22, PALETTE.text, 'center', true);
    }
    drawMinimap(state);
    // Bottom-left hints.
    text('↑ gas   ↓ brake   ← → steer   P pause   M mute', 24, VIEW.height - 16, 14, PALETTE.muted, 'left');
    if (ui.muted) text('MUTED', 24, VIEW.height - 38, 14, PALETTE.muted, 'left');
  }

  function drawMinimap(state) {
    const track = state.track;
    const bounds = track.bounds;
    const box = { x: VIEW.width - 244, y: VIEW.height - 176, w: 220, h: 152 };
    context.fillStyle = 'rgba(13, 20, 32, 0.82)';
    roundRect(box.x, box.y, box.w, box.h, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRect(box.x, box.y, box.w, box.h, 8);
    context.stroke();
    const pad = 14;
    const sx = (box.w - pad * 2) / (bounds.maxX - bounds.minX);
    const sy = (box.h - pad * 2) / (bounds.maxY - bounds.minY);
    const scale = Math.min(sx, sy);
    const ox = box.x + pad + ((box.w - pad * 2) - (bounds.maxX - bounds.minX) * scale) / 2;
    const oy = box.y + pad + ((box.h - pad * 2) - (bounds.maxY - bounds.minY) * scale) / 2;
    const px = (x) => ox + (x - bounds.minX) * scale;
    const py = (y) => oy + (y - bounds.minY) * scale;
    context.beginPath();
    context.moveTo(px(track.xs[0]), py(track.ys[0]));
    for (let i = 1; i < track.count; i += 1) context.lineTo(px(track.xs[i]), py(track.ys[i]));
    context.closePath();
    context.strokeStyle = '#8b93a3';
    context.lineWidth = 5;
    context.stroke();
    // Start line tick.
    const start = { x: 0, y: 0, angle: 0, index: 0 };
    track.pointAt(0, start);
    context.strokeStyle = PALETTE.text;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(px(start.x) - 4, py(start.y));
    context.lineTo(px(start.x) + 4, py(start.y));
    context.stroke();
    // Cars, player on top with a ring.
    for (const car of state.cars) {
      if (car.isPlayer) continue;
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(px(car.x), py(car.y), 3.5, 0, Math.PI * 2);
      context.fill();
    }
    const player = state.cars[0];
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(px(player.x), py(player.y), 4.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(px(player.x), py(player.y), 7, 0, Math.PI * 2);
    context.stroke();
    text(track.def.name, box.x + box.w / 2, box.y - 8, 12, PALETTE.muted, 'center', true);
  }

  function drawPanel(title, lines, prompt, width) {
    const w = width || 640;
    const lineH = 30;
    const height = 120 + lines.length * lineH + 64;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(16, 24, 38, 0.94)';
    roundRect(x, y, w, height, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRect(x, y, w, height, 12);
    context.stroke();
    text(title, VIEW.width / 2, y + 62, 40, PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 112 + i * lineH, 19, PALETTE.muted, 'center');
    }
    if (prompt) text(prompt, VIEW.width / 2, y + height - 26, 20, PALETTE.gold, 'center', true);
    return { x, y, w, h: height };
  }

  function drawTitle(state, ui) {
    const layout = titleLayout();
    context.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    // Dim the world behind the menu.
    context.fillStyle = 'rgba(10, 16, 28, 0.72)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('SENJA GRAND PRIX', VIEW.width / 2, 92, 58, PALETTE.text, 'center', true);
    text('Three laps. Seven cars. One sunset circuit — brake late, drift proud.', VIEW.width / 2, 128, 19, PALETTE.muted, 'center');
    text('CHOOSE YOUR TRACK  (keys 1 / 2)', 180, 222, 15, PALETTE.muted, 'left', true);
    TRACKS.forEach((track, index) => {
      const card = layout.trackCards[index];
      const selected = ui.trackIndex === index;
      const hovered = ui.pointer && ui.pointer.x >= card.x && ui.pointer.x <= card.x + card.w
        && ui.pointer.y >= card.y && ui.pointer.y <= card.y + card.h;
      context.fillStyle = selected ? 'rgba(242, 201, 76, 0.16)' : 'rgba(16, 24, 38, 0.9)';
      roundRect(card.x, card.y, card.w, card.h, 10);
      context.fill();
      context.strokeStyle = selected ? PALETTE.gold : hovered ? PALETTE.text : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 1;
      roundRect(card.x, card.y, card.w, card.h, 10);
      context.stroke();
      text(`${index + 1}. ${track.name}`, card.x + 18, card.y + 34, 22, PALETTE.text, 'left', true);
      text(track.tag, card.x + 18, card.y + 62, 15, PALETTE.muted, 'left');
      text(`Lap record ${track.lapRecord}`, card.x + 18, card.y + 88, 15, PALETTE.gold, 'left');
    });
    text('CHOOSE YOUR CAR', 180, 382, 15, PALETTE.muted, 'left', true);
    CARS.forEach((car, index) => {
      const card = layout.carCards[index];
      const selected = ui.carIndex === index;
      const hovered = ui.pointer && ui.pointer.x >= card.x && ui.pointer.x <= card.x + card.w
        && ui.pointer.y >= card.y && ui.pointer.y <= card.y + card.h;
      context.fillStyle = selected ? 'rgba(242, 201, 76, 0.16)' : 'rgba(16, 24, 38, 0.9)';
      roundRect(card.x, card.y, card.w, card.h, 10);
      context.fill();
      context.strokeStyle = selected ? PALETTE.gold : hovered ? PALETTE.text : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 1;
      roundRect(card.x, card.y, card.w, card.h, 10);
      context.stroke();
      // Car swatch: a top-down silhouette in its colour.
      context.save();
      context.translate(card.x + 44, card.y + 42);
      context.rotate(0);
      context.fillStyle = car.color;
      context.beginPath();
      context.moveTo(26, 0);
      context.lineTo(14, -10);
      context.lineTo(-18, -10);
      context.lineTo(-22, 0);
      context.lineTo(-18, 10);
      context.lineTo(14, 10);
      context.closePath();
      context.fill();
      context.fillStyle = '#20242c';
      roundRect(-6, -6, 12, 12, 3);
      context.fill();
      context.restore();
      text(car.name, card.x + 86, card.y + 40, 20, PALETTE.text, 'left', true);
      text(car.blurb, card.x + 18, card.y + 76, 13, PALETTE.muted, 'left');
      const bars = [
        ['SPD', car.topSpeed / 560],
        ['ACC', car.accel / 520],
        ['GRP', car.grip / 7],
      ];
      bars.forEach((bar, b) => {
        const bx = card.x + 18 + b * 92;
        text(bar[0], bx, card.y + 104, 12, PALETTE.muted, 'left', true);
        context.fillStyle = '#2c3a52';
        context.fillRect(bx, card.y + 112, 78, 8);
        context.fillStyle = car.color;
        context.fillRect(bx, card.y + 112, 78 * bar[1], 8);
      });
    });
    const button = layout.startButton;
    const hovered = ui.pointer && ui.pointer.x >= button.x && ui.pointer.x <= button.x + button.w
      && ui.pointer.y >= button.y && ui.pointer.y <= button.y + button.h;
    context.fillStyle = hovered ? '#ffd76a' : PALETTE.gold;
    roundRect(button.x, button.y, button.w, button.h, 10);
    context.fill();
    text('START RACE', VIEW.width / 2, button.y + 37, 24, '#101826', 'center', true);
    text('↑ gas   ↓ brake   ← → steer   ·   click a card to pick it, then START', VIEW.width / 2, 668, 15, PALETTE.muted, 'center');
  }

  function drawResults(state) {
    const player = state.cars[0];
    const ranked = state.cars.slice().sort((a, b) => a.position - b.position);
    const lines = [
      `You finished ${ORDINALS[player.position - 1]} of ${state.cars.length} — total ${formatTime(player.totalTime)}`,
      `Best lap ${formatTime(player.bestLap)}   ·   Laps: ${player.lapTimes.map((t) => formatTime(t)).join('  ')}`,
    ];
    // Panel tall enough for the standings table below the two summary lines.
    const w = 760;
    const height = 120 + lines.length * 30 + 64 + ranked.length * 26 + 14;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(16, 24, 38, 0.94)';
    roundRect(x, y, w, height, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRect(x, y, w, height, 12);
    context.stroke();
    text(player.position === 1 ? 'YOU WIN THE SENJA GRAND PRIX!' : 'RACE COMPLETE', VIEW.width / 2, y + 62, 40, PALETTE.text, 'center', true);
    lines.forEach((line, i) => {
      text(line, VIEW.width / 2, y + 112 + i * 30, 19, PALETTE.muted, 'center');
    });
    ranked.forEach((car, index) => {
      const rowY = y + 112 + lines.length * 30 + 12 + index * 26;
      text(`${ORDINALS[index]}`, x + 30, rowY, 17, car.isPlayer ? PALETTE.gold : PALETTE.text, 'left', true);
      text(car.isPlayer ? `${car.name} (YOU)` : car.name, x + 100, rowY, 17, car.isPlayer ? PALETTE.gold : PALETTE.text, 'left');
      text(car.finished ? formatTime(car.finishTime) : `Lap ${Math.min(car.lap, 3)}/3`, x + w - 30, rowY, 17, PALETTE.muted, 'right');
    });
    text('Press R or Enter to race again  ·  Esc for the title screen', VIEW.width / 2, y + height - 26, 20, PALETTE.gold, 'center', true);
  }

  /** Paint one frame. `ui` carries the selection, pointer and countdown for this screen. */
  function draw(state, screen, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (screen === SCREEN_TITLE) {
      // The title lives over the track, cars parked on the grid.
      drawWorld(state);
      drawTitle(state, ui);
      return;
    }
    drawWorld(state);
    if (screen === SCREEN_OVER) {
      drawResults(state);
      return;
    }
    drawHud(state, screen, ui);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The race waits for you.'], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, layout: titleLayout(), view };
}
