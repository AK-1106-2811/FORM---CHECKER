import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { ReviewIndex, predict } from "../frontend/studio/classifier.js";
import { models } from "../frontend/studio/models.js";
import { SetTracker, exercises } from "../frontend/studio/motion.js";
const all = JSON.parse(readFileSync("models.json"));
const expected = JSON.parse(readFileSync("predictions.json"));
let scores = 0,
  alerts = 0;
for (const d of expected) {
  const { key } = d;
  if (d.features) {
    const score = predict(all[key], d.features);
    assert.ok(Math.abs(score - d.score) < 1e-7, d.id);
    scores++;
  }
  const { frames, ratio } = JSON.parse(readFileSync("study/" + d.id + ".json"));
  const classifier = new ReviewIndex(key, null);
  const t = new SetTracker({ key, tempo: exercises[key][4], target: exercises[key][3] });
  for (const [ts, p] of frames) {
    const f = t.process(p, ts, ratio);
    classifier.add(p, ts, ratio, !!f.quality);
  }
  const screen = classifier.finish();
  if (!models[key]) {
    assert.equal(screen, null);
    continue;
  }
  if (d.score === null) {
    assert.equal(screen.length, 0);
    continue;
  }
  assert.ok(t.reps.length || t.assess(), d.id);
  assert.equal(screen.length, 1, d.id);
  assert.equal(screen[0].flag, d.score >= 0.5, d.id);
  alerts += screen[0].flag;
}
console.log(
  scores,
  "scores verified,",
  expected.length,
  "end-to-end JS traces,",
  alerts,
  "model alerts",
);
