// A deterministic, explicitly labelled sample. Same state machine as camera sessions.
import { rad, SetTracker, exercises } from "./motion.js";
export const photo = [];
for (const [i, x, y] of [
  [11, 697, 316],
  [13, 899, 313],
  [15, 1070, 302],
  [23, 506, 620],
  [25, 769, 597],
  [27, 656, 837],
  [31, 704, 922],
])
  photo[i] = { x: x / 1536, y: y / 1024, v: 1 };
export function pose(key, value) {
  const p = [];
  function put(i, x, y) {
    p[i] = { x: x / 1.5, y, v: 1 };
  }
  function limb(i, j, l, d) {
    put(i, p[j].x * 1.5 + l * Math.cos(d * rad), p[j].y + l * Math.sin(d * rad));
  }
  const bend = 180 - value;
  if (key === "push") {
    put(15, 1.04, 0.76);
    limb(13, 15, 0.18, -90 - bend * 0.25);
    limb(11, 13, 0.18, -90 + bend * 0.75);
    limb(23, 11, 0.34, 158 + bend * 0.14);
    put(27, 0.26, 0.71);
    put(25, (p[27].x + p[23].x) * 0.75, (p[27].y + p[23].y) / 2);
    put(31, 0.24, 0.77);
  } else {
    const squat = ["squat", "split"].includes(key),
      hinge = key === "hinge";
    put(27, 0.72, 0.89);
    limb(31, 27, 0.105, 21);
    const dir = squat ? bend * 0.32 : hinge ? 12 : 2;
    limb(25, 27, 0.21, -90 + dir);
    limb(23, 25, 0.21, -90 + dir - (squat ? bend : hinge ? 27 : 5));
    limb(11, 23, 0.27, -90 + (squat ? bend * 0.36 : hinge ? bend - 15 : 0));
    const elbow = key === "press" ? 12 - value * 0.6 : squat ? 0 : 85;
    limb(13, 11, 0.145, elbow);
    limb(15, 13, 0.145, elbow - (["press", "curl"].includes(key) ? bend : 5));
  }
  if (key === "press")
    for (const point of p)
      if (point) {
        point.x = 0.48 + 0.8 * (point.x - 0.48);
        point.y = 1 + 0.8 * (point.y - 1);
      }
  return p;
}
export function demo(cfg) {
  const tracker = new SetTracker(cfg);
  let t = 0;
  const press = cfg.key === "press",
    rest = press ? 89 : 174;
  const target = exercises[cfg.key][3];
  function add(v) {
    tracker.process(pose(cfg.key, v), t, 1.5);
    t += 50;
  }
  for (let i = 0; i < 14; i++) add(rest);
  for (const [delta, duration] of [
    [-6, 1],
    [12, 0.72],
    [-8, 1.08],
    [-2, 1.32],
    [-5, 1],
  ]) {
    const n = Math.round(1.26 * duration * exercises[cfg.key][4] * 20);
    for (let i = 0; i <= n; i++) {
      const peak = target + (press ? -delta : delta);
      add(rest + (peak - rest) * Math.sin((Math.PI * i) / n) ** 2);
    }
    for (let i = 0; i < 6; i++) add(rest);
  }
  return tracker;
}
