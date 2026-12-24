// Pure, deterministic feature extraction shared with the offline trainer.
// Coordinates and landmark confidences never enter the classifier.
const deg = 180 / Math.PI;
function quantile(values, q) {
  const sorted = values.slice().sort((a, b) => a - b);
  const x = (sorted.length - 1) * q,
    i = Math.floor(x);
  return sorted[i] + (sorted[Math.ceil(x)] - sorted[i]) * (x - i);
}
export function signals(key, p, s, ratio, t) {
  if (!["curl", "squat", "press", "push"].includes(key)) return null;
  const point = (i) => p[i + s];
  const ids =
    key === "squat" ? [11, 23, 25, 27] : key === "push" ? [11, 13, 15, 23, 27] : [11, 13, 15, 23];
  if (
    !ids.every((i) => {
      const a = point(i);
      return a && a.v >= 0.52 && a.x > 0 && a.y > 0 && a.x < 1 && a.y < 1;
    })
  )
    return null;
  const x = (i, j) => (point(i).x - point(j).x) * ratio;
  const y = (i, j) => point(i).y - point(j).y;
  const len = (i, j) => Math.hypot(x(i, j), y(i, j));
  const orientation = (i, j) => deg * Math.atan2(x(i, j), y(i, j));
  const angle = (i, j, k) => Math.abs(((orientation(i, j) - orientation(k, j) + 540) % 360) - 180);
  const torso = len(11, 23);
  if (torso < 0.105 || (key === "push" ? Math.abs(x(11, 23)) < Math.abs(y(11, 23)) : y(11, 23) >= 0))
    return null;
  const [a, b, c] = key === "squat" ? [23, 25, 27] : [11, 13, 15];
  if (Math.min(len(a, b), len(b, c)) < 0.04) return null;
  const joint = angle(a, b, c),
    tilt = Math.abs(orientation(23, 11));
  const v = { joint, lean: key === "push" ? Math.abs(90 - tilt) : tilt };
  if (key === "push") {
    v.bend = 180 - angle(11, 23, 27);
    v.body = y(23, 11) / torso;
    v.depth = y(13, 11) / torso;
    v.forearm = Math.abs(orientation(15, 13));
  } else if (key === "squat") {
    v.thigh = 90 - Math.abs(orientation(25, 23));
    v.shin = Math.abs(orientation(27, 25));
    v.hip = angle(11, 23, 25);
    v.depth = y(25, 23) / torso;
  } else {
    v.raise = y(11, 15) / torso;
    v.elbow = y(11, 13) / torso;
    v.arm = Math.abs(orientation(13, 11));
    v.offset = Math.abs(x(15, 11)) / torso;
    if (key === "press" && v.raise < -0.35) return null;
  }
  if (!Object.values(v).every(Number.isFinite)) return null;
  return { v, t, s, weight: Math.min(...ids.map((i) => point(i).v)) };
}
// All statistics use the same anatomical side. A short or stationary
// fragment cannot support a set-level prediction.
export function vector(rows) {
  if (rows.length < 10 || rows.at(-1).t - rows[0].t < 1800) return null;
  const features = {};
  for (const field of Object.keys(rows[0].v)) {
    const a = rows.map((r) => r.v[field]);
    const low = quantile(a, 0.07),
      high = quantile(a, 0.93);
    features[field + "Low"] = low;
    features[field + "High"] = high;
    features[field + "Mid"] = quantile(a, 0.5);
    features[field + "Span"] = high - low;
  }
  return features.jointSpan >= 25 ? features : null;
}
export class SignalWindow {
  constructor(key, side) {
    this.key = key;
    this.side = side;
    this.groups = [[], []];
    this.first = null;
    this.frames = 0;
    this.last = -Infinity;
  }
  add(points, t, ratio) {
    if (!Number.isFinite(t) || t - this.last < 60) return;
    this.first ??= t;
    this.last = t;
    this.frames++;
    for (const s of [0, 1]) {
      if (this.side != null && s !== this.side) continue;
      const row = signals(this.key, points, s, ratio, t);
      if (row) this.groups[s].push(row);
    }
  }
  sample() {
    const scores = this.groups.map((rows) => rows.reduce((sum, r) => sum + r.weight, 0));
    const rows = this.groups[Number(scores[1] > scores[0])];
    if (rows.length < 10 || rows.length < this.frames * 0.3) return null;
    const features = vector(rows);
    return features
      ? { features, side: rows[0].s, start: rows[0].t, end: rows.at(-1).t, frames: rows.length }
      : null;
  }
}
