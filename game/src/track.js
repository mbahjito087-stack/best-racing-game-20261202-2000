// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled into dense points about 5 px apart. Everything the race needs —
// where a car is on the track, how far along it has travelled, the racing
// line ahead, how sharp the next corner is — is answered from that table.
import { TRACK_HALF } from './config.js';

/** Distance between dense samples along the centreline. */
const SAMPLE = 5;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Wrap an index into the dense table. */
function wrap(index, count) {
  return ((index % count) + count) % count;
}

export function buildTrack(def) {
  const points = def.points;
  const count = points.length;
  // Sample each spline span finely, then re-walk the polyline in equal
  // arc-length steps: the dense table must be uniform, because the race
  // measures progress by counting dense points (one index = one step).
  const fineX = [];
  const fineY = [];
  for (let span = 0; span < count; span += 1) {
    const p0 = points[wrap(span - 1, count)];
    const p1 = points[span];
    const p2 = points[wrap(span + 1, count)];
    const p3 = points[wrap(span + 2, count)];
    const steps = 48;
    for (let s = 0; s < steps; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / steps);
      fineX.push(x);
      fineY.push(y);
    }
  }
  const fineCount = fineX.length;
  const fineCum = new Float64Array(fineCount + 1);
  for (let i = 0; i < fineCount; i += 1) {
    const j = (i + 1) % fineCount;
    fineCum[i + 1] = fineCum[i] + Math.hypot(fineX[j] - fineX[i], fineY[j] - fineY[i]);
  }
  const fineLength = fineCum[fineCount];
  const xs = [];
  const ys = [];
  let next = 0;
  for (let i = 0; i < fineCount; i += 1) {
    while (next < fineLength && fineCum[i] <= next && next <= fineCum[i + 1]) {
      const spanLen = fineCum[i + 1] - fineCum[i] || 1;
      const t = (next - fineCum[i]) / spanLen;
      const j = (i + 1) % fineCount;
      xs.push(fineX[i] + (fineX[j] - fineX[i]) * t);
      ys.push(fineY[i] + (fineY[j] - fineY[i]) * t);
      next += SAMPLE;
    }
  }
  // The seam point (distance ~ the full length) is the start point again: drop it.
  if (xs.length > 1) {
    const dx = xs[xs.length - 1] - xs[0];
    const dy = ys[ys.length - 1] - ys[0];
    if (dx * dx + dy * dy < SAMPLE * SAMPLE * 0.25) {
      xs.pop();
      ys.pop();
    }
  }
  const n = xs.length;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    cum[i + 1] = cum[i] + Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
  }
  const length = cum[n];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i += 1) {
    minX = Math.min(minX, xs[i]);
    minY = Math.min(minY, ys[i]);
    maxX = Math.max(maxX, xs[i]);
    maxY = Math.max(maxY, ys[i]);
  }

  /** Centreline point + heading at `distance` along the loop (wraps). */
  function pointAt(distance, out) {
    let d = ((distance % length) + length) % length;
    // Binary search the cumulative table.
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, n - 1);
    const j = (i + 1) % n;
    const span = cum[i + 1] - cum[i] || 1;
    const t = Math.min(1, Math.max(0, (d - cum[i]) / span));
    out.x = xs[i] + (xs[j] - xs[i]) * t;
    out.y = ys[i] + (ys[j] - ys[i]) * t;
    out.angle = Math.atan2(ys[j] - ys[i], xs[j] - xs[i]);
    out.index = i;
    return out;
  }

  /** Index of the dense point nearest (x, y); brute force is fast enough at ~500 points. */
  function nearestIndex(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i += 1) {
      const dx = xs[i] - x;
      const dy = ys[i] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  /**
   * How sharp the track is `ahead` px from `distance`: the heading change over
   * the next stretch, in radians. AI brakes when this is large; the player
   * reads it in the kerbs and the minimap.
   */
  function cornerAhead(distance, ahead) {
    const a = pointAt(distance + 30, { x: 0, y: 0, angle: 0, index: 0 }).angle;
    const b = pointAt(distance + ahead, { x: 0, y: 0, angle: 0, index: 0 }).angle;
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  /**
   * The tightest corner radius (px) within `ahead` px of `distance`, sampled
   * every 30 px. Infinity when the stretch is straight. A corner that starts
   * near the end of the window still counts: the endpoint-to-endpoint bend
   * above would miss it until it is too late to brake.
   */
  function minRadiusAhead(distance, ahead) {
    const step = 30;
    const probe = { x: 0, y: 0, angle: 0, index: 0 };
    let prev = pointAt(distance + step, probe).angle;
    let minR = Infinity;
    for (let d = step * 2; d <= ahead; d += step) {
      const now = pointAt(distance + d, probe).angle;
      let diff = now - prev;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.abs(diff);
      if (turn > 0.02) minR = Math.min(minR, step / turn);
      prev = now;
    }
    return minR;
  }

  return {
    def,
    xs,
    ys,
    count: n,
    length,
    half: TRACK_HALF,
    bounds: { minX, minY, maxX, maxY },
    pointAt,
    nearestIndex,
    cornerAhead,
    minRadiusAhead,
  };
}
