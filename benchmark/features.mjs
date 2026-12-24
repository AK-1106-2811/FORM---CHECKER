// Run with Node from the private data directory, never under the web root.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { SignalWindow } from "../frontend/studio/signals.js";
import { SetTracker, exercises } from "../frontend/studio/motion.js";
const manifest = JSON.parse(readFileSync("manifest.json")).sort((a, b) => a.id.localeCompare(b.id));
const unique = new Map();
for (const d of manifest) {
  if (!unique.has(d.sha)) unique.set(d.sha, []);
  unique.get(d.sha).push(d);
}
const rows = [],
  tails = [];
for (const copies of unique.values()) {
  if (copies.some((c) => c.bad !== copies[0].bad)) continue;
  const d = copies[0];
  const path = (d.view === "side" ? "study/" : "extratraces/") + d.id + ".json";
  if (!existsSync(path)) {
    if (process.argv.includes("--partial")) continue;
    throw Error("Missing trace " + path);
  }
  if (d.subject <= 16) {
    const tailPath = "tails/" + d.id + ".json";
    if (existsSync(tailPath)) {
      const tail = JSON.parse(readFileSync(tailPath));
      const windows = new Map();
      for (const [t, p] of tail.frames) {
        const bucket = Math.floor(t / 10000);
        if (!windows.has(bucket)) windows.set(bucket, new SignalWindow(d.key));
        windows.get(bucket).add(p, t, tail.ratio);
      }
      for (const [bucket, window] of windows) {
        const sample = window.sample();
        if (sample) tails.push({ ...d, features: sample.features, bucket });
      }
    }
  }
  const { ratio, frames } = JSON.parse(readFileSync(path));
  const { key } = d;
  const w = new SignalWindow(key);
  const tracker = new SetTracker({ key, target: exercises[key][3], tempo: exercises[key][4] });
  let good = 0;
  for (const [t, p] of frames) {
    w.add(p, t, ratio);
    if (tracker.process(p, t, ratio).quality) good++;
  }
  const a = tracker.assess(),
    v = w.sample();
  rows.push({
    ...d,
    features: v?.features ?? null,
    visible: good,
    frames: frames.length,
    reps: tracker.reps.length,
    range: tracker.reps.length ? Number(tracker.reps.some((r) => !r.rangeOK)) : null,
    rules: a ? Number(a.flags.length > 0) : null,
  });
}
writeFileSync("vectors.json", JSON.stringify(rows));
console.log(
  "Inputs, distinct, consistent, with motion",
  manifest.length,
  unique.size,
  rows.length,
  rows.filter((x) => x.features).length,
);

writeFileSync("tailvectors.json", JSON.stringify(tails));
console.log("Additional development windows", tails.length);
