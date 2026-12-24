import { SignalWindow } from "./signals.js";
import { models } from "./models.js";

export function predict(model, features) {
  const x = model.names.map((name) => features[name]);
  if (!x.every(Number.isFinite)) return null;
  if (model.trees) {
    let total = 0;
    for (let node of model.trees) {
      while (Array.isArray(node)) node = Math.fround(x[node[0]]) <= node[1] ? node[2] : node[3];
      total += node;
    }
    return total / model.trees.length;
  }
  const z = x.reduce(
    (sum, f, j) =>
      sum + model.weights[j] * Math.max(-3, Math.min(3, (f - model.mean[j]) / model.scale[j])),
    model.bias,
  );
  return 1 / (1 + Math.exp(-z));
}

// Split long sets into the time windows used in training. Local pauses end
// the current window. Never save features, scores or raw landmarks to disk.
export class ReviewIndex {
  constructor(key, side) {
    this.model = models[key];
    this.key = key;
    this.side = side;
    this.results = [];
  }
  flush() {
    const w = this.current;
    this.current = null;
    if (!w) return;
    const sample = w.sample();
    if (!sample || this.accepted < w.frames * 0.3) return;
    const score = predict(this.model, sample.features);
    if (score !== null)
      this.results.push({
        start: sample.start,
        end: sample.end,
        side: sample.side,
        flag: score >= 0.5,
      });
  }
  add(points, t, ratio, accepted) {
    if (!this.model) return;
    if (this.current && (t - this.current.first >= 10000 || t - this.current.last > 480)) this.flush();
    if (!this.current) {
      this.current = new SignalWindow(this.key, this.side);
      this.accepted = 0;
    }
    const before = this.current.frames;
    this.current.add(points, t, ratio);
    if (accepted && this.current.frames !== before) this.accepted++;
  }
  finish() {
    this.flush();
    return this.model ? this.results : null;
  }
}
