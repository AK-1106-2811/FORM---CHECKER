// Create baseline.mjs from the original motion.js as documented in VALIDATION.md.
import { readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { SetTracker, angle, mean } from "../frontend/studio/motion.js";
const baseline = await import(pathToFileURL(resolve("baseline.mjs")));
for (const key of ["squat", "push"]) {
  const models = [];
  for (const variant of ["pose", "full"]) {
    const estimates = new Map();
    for (const file of readdirSync("penn/" + variant)) {
      const d = JSON.parse(readFileSync("penn/" + variant + "/" + file));
      if (d.key !== key || d.train !== -1) continue;
      const Tracker = variant === "pose" ? baseline.SetTracker : SetTracker;
      const tracker = new Tracker({ key, side: d.side, target: 90, tempo: 3 });
      for (const [t, points, gt] of d.frames) {
        const { value } = tracker.process(points, t, d.ratio);
        if (!gt) continue;
        const reference = angle(...gt);
        if (Number.isFinite(reference))
          estimates.set(file + "-" + t, Number.isFinite(value) ? Math.abs(value - reference) : null);
      }
    }
    models.push(estimates);
  }
  const paired = [...models[0].keys()].filter((id) => models.every((m) => m.get(id) != null));
  console.log(key, "paired", paired.length);
  for (const m of models) {
    const errors = paired.map((id) => m.get(id)).sort((a, b) => a - b);
    console.log(
      "coverage",
      [...m.values()].filter(Number.isFinite).length,
      m.size,
      "mean absolute error",
      mean(errors).toFixed(2),
      "90th percentile",
      errors[Math.floor(0.9 * errors.length)].toFixed(2),
    );
  }
}
