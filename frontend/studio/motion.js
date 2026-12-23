// Distances and angles use a common pixel scale, not independently normalized x/y.
export const exercises = {
  squat: [
    "Bodyweight squat",
    "Knee",
    [23, 25, 27],
    95,
    3,
    "Stand tall, squat, then return to standing. Keep your ankles in view.",
  ],
  split: [
    "Split squat",
    "Knee",
    [23, 25, 27],
    95,
    3,
    "Put the working leg closest to the camera. Lower in place and return.",
  ],
  hinge: [
    "Hip hinge",
    "Hip",
    [11, 23, 25],
    100,
    3,
    "Start upright. Hinge at the hips, then stand tall again.",
  ],
  push: [
    "Push-up",
    "Elbow",
    [11, 13, 15],
    90,
    2.5,
    "Start with arms extended. Keep your shoulders, hips and feet visible.",
  ],
  curl: [
    "Biceps curl",
    "Elbow",
    [11, 13, 15],
    60,
    3,
    "Face sideways with your arm straight. Curl the near arm, then lower it.",
  ],
  press: [
    "Shoulder press",
    "Elbow",
    [11, 13, 15],
    160,
    3,
    "Start with elbows bent. Press overhead and return. Leave space above your hands.",
  ],
};
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
export const rad = Math.PI / 180;
export function angle(a, b, c) {
  if (!a || !b || !c) return NaN;
  const u = a.x - b.x,
    v = a.y - b.y,
    w = c.x - b.x,
    z = c.y - b.y;
  if (Math.hypot(u, v) * Math.hypot(w, z) < 1e-6) return NaN;
  return Math.atan2(Math.abs(u * z - v * w), u * w + v * z) / rad;
}
export const bySide = (ids, s) => ids.map((i) => i + s);
export const visible = (p) =>
  !!p && p.v >= 0.52 && p.x > 0.005 && p.x < 0.995 && p.y > 0.005 && p.y < 0.995;
export function measure(p, ids, ratio) {
  return angle(...ids.map((i) => p[i] && { x: p[i].x * ratio, y: p[i].y }));
}
export function selectSide(p, key, preferred) {
  const ids = exercises[key][2];
  const need = [
    ...new Set([...ids, 11, 23, ...(["squat", "hinge", "split", "push"].includes(key) ? [27] : [])]),
  ];
  const score = [0, 1].map((s) => Math.min(...need.map((i) => (visible(p[i + s]) ? p[i + s].v : 0))));
  const s = preferred ?? (score[0] >= score[1] ? 0 : 1);
  return { s, quality: score[s] };
}
export function summary(reps) {
  const times = reps.map((r) => r.seconds),
    avg = mean(times);
  return {
    count: reps.length,
    tempo: avg,
    peak: mean(reps.map((r) => r.peak)),
    hit: reps.filter((r) => r.rangeOK && r.timeOK).length,
    consistency:
      times.length < 2
        ? null
        : Math.round(100 * clamp(1 - Math.sqrt(mean(times.map((t) => (t - avg) ** 2))) / avg, 0, 1)),
  };
}
export class SetTracker {
  constructor(config) {
    this.cfg = { ...config };
    this.reps = [];
    this.history = [];
    this.lost = 0;
    this.frames = 0;
    this.skipped = 0;
    this.reset();
  }
  reset() {
    this.ready = false;
    this.hold = null;
    this.side = null;
    this.last = null;
    this.active = null;
    this.smooth = null;
    this.startPose = null;
  }
  gap(t) {
    if (this.last != null && t - this.last > 480) {
      if (this.active) this.skipped++;
      this.reset();
    }
  }
  process(points, t, ratio) {
    this.frames++;
    this.gap(t);
    const { key, side, target, tempo } = this.cfg;
    const press = key === "press";
    const { s, quality } = selectSide(points, key, this.side ?? side);
    const ids = bySide(exercises[key][2], s);
    const raw = measure(points, ids, ratio);
    const invalid = (hint) => {
      this.lost++;
      if (this.active) this.active.gaps++;
      this.hold = null;
      return { hint, quality: 0, phase: "Waiting" };
    };
    if (!quality || !Number.isFinite(raw)) return invalid("Keep your working side fully in frame");
    const a = points[11],
      b = points[12],
      hip = points[23 + s],
      shoulder = points[11 + s];
    const dist = (x, y) => Math.hypot((x.x - y.x) * ratio, x.y - y.y);
    if (dist(hip, shoulder) < 0.105) return invalid("Move closer to the camera");
    if (visible(a) && visible(b) && dist(a, b) > dist(hip, shoulder) * 0.64)
      return invalid("Turn sideways to the camera");
    if (ids.slice(1).some((id, i) => dist(points[id], points[ids[i]]) < 0.04))
      return invalid("Show the whole joint from the side");
    if (
      key === "push"
        ? Math.abs(hip.x - shoulder.x) * ratio < Math.abs(hip.y - shoulder.y)
        : key !== "hinge" && key !== "squat" && hip.y < shoulder.y
    )
      return invalid("Check your starting position");
    if (this.last !== null && t <= this.last) return invalid("Waiting for a new frame");
    const alpha = this.last === null ? 1 : 1 - Math.exp(-(t - this.last) / 65);
    this.last = t;
    this.smooth = this.smooth == null ? raw : this.smooth + (raw - this.smooth) * alpha;
    const value = Math.round(this.smooth);
    // In this internal coordinate all movements begin at high extension.
    const x = press ? 240 - value : value;
    const sample = { t, x, value, s, quality, points, ratio };
    const result = { ...sample, phase: "Ready", hint: "Begin when ready" };
    if (!this.ready) {
      result.phase = "Setup";
      if (x < (press ? 125 : 148)) {
        this.hold = null;
        return { ...result, hint: press ? "Start with elbows bent" : "Start in the extended position" };
      }
      this.hold ??= t;
      if (t - this.hold < 220) return { ...result, hint: "Hold your start position" };
      this.side = s;
      this.ready = true;
      this.rest = x;
    }
    if (!this.active) {
      if (x > this.rest) this.rest = x;
      if (x > this.rest - 14) {
        this.startPose = sample;
        return result;
      }
      const init = this.startPose ?? sample;
      this.active = {
        start: init.t,
        min: x,
        bottom: t,
        samples: [init],
        last: init.t,
        top: this.rest,
        gaps: 0,
      };
    }
    const rep = this.active;
    if (t - rep.start > 20000) {
      this.reset();
      this.skipped++;
      return { ...result, hint: "Reset at the start position", phase: "Reset" };
    }
    if (t - rep.last >= 60) {
      rep.samples.push(sample);
      rep.last = t;
    }
    if (x <= rep.min) {
      rep.min = x;
      rep.bottom = t;
    }
    const returning = x > rep.min + 8;
    const reached = press ? 240 - rep.min >= target : rep.min <= target;
    result.phase = returning
      ? "Return"
      : reached
        ? "Target reached"
        : key === "curl"
          ? "Curl"
          : press
            ? "Press"
            : "Lower";
    result.hint = returning
      ? "Return to your start position"
      : reached
        ? "Range target reached"
        : "Move at your own pace";
    if (x < Math.max(rep.top - 12, press ? 120 : 145)) return result;
    this.active = null;
    this.startPose = sample;
    const ms = t - rep.start;
    if (rep.top - rep.min < 32 || ms < 480 || rep.samples.length < 5 || t - rep.bottom < 100) {
      this.skipped++;
      return { ...result, phase: "Reset", hint: "Short movement skipped" };
    }
    const peak = press ? 240 - rep.min : rep.min;
    const seconds = ms / 1000;
    const timeOK = Math.abs(seconds - tempo) <= Math.max(0.45, tempo * 0.2);
    if (rep.samples.at(-1).t !== t) rep.samples.push(sample);
    const completed = {
      peak,
      seconds,
      out: (rep.bottom - rep.start) / 1000,
      back: (t - rep.bottom) / 1000,
      rangeOK: reached,
      timeOK,
      gaps: rep.gaps,
      confidence: Math.round(mean(rep.samples.map((f) => f.quality)) * 100),
      cue: !reached
        ? "Range short by " + Math.abs(peak - target) + "°"
        : !timeOK
          ? seconds < tempo
            ? "Faster than target"
            : "Slower than target"
          : "On target",
    };
    this.reps.push(completed);
    this.history.push(rep.samples);
    return { ...result, completed, phase: "Complete", hint: completed.cue };
  }
}
// Compare at the same movement phase, even when rep durations differ.
export function atPhase(samples, rep, f) {
  const ms = samples[0].t + 1000 * (f < 0.5 ? 2 * f * rep.out : rep.out + (2 * f - 1) * rep.back);
  return samples.reduce((a, b) => (Math.abs(a.t - ms) < Math.abs(b.t - ms) ? a : b));
}
