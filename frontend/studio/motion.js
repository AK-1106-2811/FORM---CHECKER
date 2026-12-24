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
export function selectSide(p, key, preferred, ratio = 1) {
  const ids = exercises[key][2];
  const need = [
    ...new Set([...ids, 11, 23, ...(["squat", "hinge", "split", "push"].includes(key) ? [27] : [])]),
  ];
  const score = [0, 1].map((s) => Math.min(...need.map((i) => (visible(p[i + s]) ? p[i + s].v : 0))));
  // Rear legs can have higher landmark confidence. Among clearly separated
  // ankles, favor the front foot using the more horizontal heel-to-toe axis.
  if (key === "split" && preferred == null && visible(p[27]) && visible(p[28])) {
    const step = (p[27].x - p[28].x) * ratio;
    const direction = [0, 1].map((s) =>
      visible(p[31 + s]) && visible(p[29 + s]) ? (p[31 + s].x - p[29 + s].x) * ratio : 0,
    );
    const [a, b] = direction.sort((a, b) => Math.abs(b) - Math.abs(a));
    if (
      Math.abs(step) > 0.12 &&
      Math.abs(a) > 0.035 &&
      (a * b >= 0 || Math.abs(a) > 1.25 * Math.abs(b))
    ) {
      const s = step * a > 0 ? 0 : 1;
      return { s, quality: score[s] };
    }
  }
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
// Keep only scalars for partial movements. Pose replay is reserved for complete reps.
function observation({ points: p, s, ratio, value, t }) {
  const tilt = (i, j) => Math.atan2((p[i + s].x - p[j + s].x) * ratio, p[i + s].y - p[j + s].y) / rad;
  const joint = (...ids) =>
    ids.every((i) => visible(p[i + s])) ? measure(p, bySide(ids, s), ratio) : NaN;
  return {
    s,
    t,
    value,
    lean: tilt(23, 11),
    arm: visible(p[13 + s]) ? tilt(13, 11) : NaN,
    knee: joint(23, 25, 27),
    line: joint(11, 23, 27),
    thigh: visible(p[25 + s]) ? 90 - Math.abs(tilt(25, 23)) : NaN,
    foot: visible(p[27 + s]) ? p[27 + s].x * ratio : NaN,
    torso: Math.hypot((p[23 + s].x - p[11 + s].x) * ratio, p[23 + s].y - p[11 + s].y),
  };
}
// Use percentiles to suppress one-frame spikes and never fill invisible joints.
export function assessForm(key, rows) {
  if (rows.length < 8 || rows.at(-1).t - rows[0].t < 550) return null;
  const pct = (field, q, abs = false) => {
    const a = rows
      .map((r) => r[field])
      .filter(Number.isFinite)
      .map((v) => (abs ? Math.abs(v) : v))
      .sort((a, b) => a - b);
    if (a.length < rows.length * 0.8) return NaN;
    const k = Math.max(1, Math.floor(a.length * q));
    return a[Math.min(a.length - 2, k)];
  };
  const low = Math.round(pct("value", 0.05)),
    high = Math.round(pct("value", 0.95));
  if (!Number.isFinite(high - low) || high - low < 25) return null;
  const flags = [],
    moments = [];
  const check = (condition, message, field, goal, abs = false) => {
    if (!condition) return;
    const distance = (r) => Math.abs((abs ? Math.abs(r[field]) : r[field]) - goal);
    const frame = rows
      .filter((r) => Number.isFinite(r[field]))
      .reduce((a, b) => (distance(a) < distance(b) ? a : b));
    flags.push(message);
    moments.push(frame.t);
  };
  const lean = Math.round(pct("lean", 0.95) - pct("lean", 0.05));
  const thigh = Math.round(pct("thigh", 0.08));
  switch (key) {
    case "push": {
      const bend = Math.round(180 - pct("line", 0.1));
      if (!Number.isFinite(bend)) return null;
      check(
        bend > 21,
        `Hip line bent about ${bend}° from straight. Check shoulder, hip and ankle alignment.`,
        "line",
        180 - bend,
      );
      check(
        low > 105,
        `Elbow angle stayed near ${low}° at the low end. Review push-up depth.`,
        "value",
        low,
      );
      break;
    }
    case "curl": {
      const swing = Math.round(pct("arm", 0.95) - pct("arm", 0.05));
      if (!Number.isFinite(swing) || swing > 95) return null;
      check(
        swing > 44,
        `Upper arm swung ${swing}°. Check elbow drift.`,
        "arm",
        pct("arm", 0.95, true),
        true,
      );
      check(
        lean > 18,
        `Torso angle changed ${lean}°. Check for rocking.`,
        "lean",
        pct("lean", 0.95, true),
        true,
      );
      check(
        low > 85,
        `Smallest sustained elbow angle was ${low}°. Review the top of the curl.`,
        "value",
        low,
      );
      break;
    }
    case "press":
      check(high < 147, `Elbow reached about ${high}°. Review overhead extension.`, "value", high);
      check(
        lean > 18,
        `Torso angle changed ${lean}°. Check for rocking under the press.`,
        "lean",
        pct("lean", 0.95, true),
        true,
      );
      check(low > 115, `Elbow stayed near ${low}° at the low end. Review the return.`, "value", low);
      break;
    case "squat":
      if (!Number.isFinite(thigh) || pct("lean", 0.9, true) > 90) return null;
      check(
        thigh > 16 && low > 95,
        `Thigh stayed about ${thigh}° above horizontal. Compare depth with your plan.`,
        "thigh",
        thigh,
      );
      check(
        pct("lean", 0.9, true) > 55,
        "Large forward torso angle. Review trunk position and camera placement.",
        "lean",
        pct("lean", 0.9, true),
        true,
      );
      break;
    case "split": {
      const shift = Math.round((100 * (pct("foot", 0.95) - pct("foot", 0.05))) / pct("torso", 0.5));
      if (!Number.isFinite(shift + thigh) || shift > 65) return null;
      check(
        shift > 35,
        `Ankle shifted ${shift}% of torso length. Check foot placement and camera stability.`,
        "foot",
        pct("foot", 0.95),
      );
      check(
        thigh > 19 && low > 105,
        `Thigh stayed about ${thigh}° above horizontal. Check depth and working side.`,
        "thigh",
        thigh,
      );
      break;
    }
    case "hinge": {
      const knee = Math.round(pct("knee", 0.1));
      if (!Number.isFinite(knee)) return null;
      check(
        knee < 110 && pct("lean", 0.9, true) < 48,
        `Knee angle reached about ${knee}° with little torso tilt. Check for a squat pattern.`,
        "knee",
        knee,
      );
      check(
        high < 145,
        `Hip angle reached about ${high}°. Review the return to standing.`,
        "value",
        high,
      );
      break;
    }
  }
  return { low, high, flags, moments, start: rows[0].t, end: rows.at(-1).t, side: rows[0].s };
}

export class SetTracker {
  constructor(config) {
    this.cfg = { ...config };
    this.reps = [];
    this.history = [];
    this.lost = 0;
    this.frames = 0;
    this.skipped = 0;
    this.windows = [];
    this.reset();
  }
  reset() {
    this.window = null;
    this.ready = false;
    this.hold = null;
    this.side = null;
    this.last = null;
    this.active = null;
    this.smooth = null;
    this.startPose = null;
  }
  assess() {
    // Use the longest uninterrupted view with measurable motion. Never
    // splice across a pause, side change or a period of missing tracking.
    const sorted = this.windows.slice().sort((a, b) => b.length - a.length);
    for (const window of sorted) {
      const check = assessForm(this.cfg.key, window);
      if (check) return check;
    }
    return null;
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
    const { s, quality } = selectSide(points, key, this.side ?? side, ratio);
    const ids = bySide(exercises[key][2], s);
    const raw = measure(points, ids, ratio);
    const invalid = (hint) => {
      this.lost++;
      if (this.active) this.active.gaps++;
      this.hold = null;
      return { hint, quality: 0, phase: "Waiting" };
    };
    if (key === "split" && side == null && visible(points[27]) && visible(points[28])) {
      if (Math.abs(points[27].x - points[28].x) * ratio < 0.1)
        return invalid("Show both feet in a split stance from the side");
      if (this.side != null && selectSide(points, key, null, ratio).s !== s)
        return invalid("Keep the front leg visible or choose the working side");
    }
    if (
      !quality ||
      !Number.isFinite(raw) ||
      !Number.isFinite(t) ||
      !Number.isFinite(ratio) ||
      ratio <= 0
    )
      return invalid("Keep your working side fully in frame");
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
    const tau = key === "push" ? 32 : 65;
    const alpha =
      this.last === null || this.previousSide !== s ? 1 : 1 - Math.exp(-(t - this.last) / tau);
    if (this.previousSide !== s) this.hold = null;
    this.previousSide = s;
    this.last = t;
    this.smooth = this.smooth == null ? raw : this.smooth + (raw - this.smooth) * alpha;
    const value = Math.round(this.smooth);
    // In this internal coordinate all movements begin at high extension.
    const x = press ? 240 - value : value;
    const sample = { t, x, value, s, quality, points, ratio };
    if (!this.window || this.window.at(-1).s !== s) {
      this.window = [];
      this.windows.push(this.window);
    }
    if (!this.window.length || t - this.window.at(-1).t >= 60) this.window.push(observation(sample));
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
      this.rest = press ? Math.min(x, 177) : x;
    }
    if (!this.active) {
      // An almost end-on upper arm can collapse to an apparent zero angle.
      // A press can still return to a bent elbow without matching that outlier.
      if (x > this.rest) this.rest = press ? Math.min(x, 177) : x;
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
    const returnThreshold = press ? clamp(rep.top - 12, 125, 165) : Math.max(rep.top - 12, 145);
    if (x < returnThreshold || (press && x - rep.min < 25)) return result;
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
    completed.form = assessForm(key, rep.samples.map(observation));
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
