import { test } from "node:test";
import assert from "node:assert/strict";
import { SetTracker, exercises, atPhase, measure, summary, selectSide } from "./studio/motion.js";
import { demo, pose } from "./studio/demo.js";
import { Marker } from "./studio/marker.js";
for (const [key, ex] of Object.entries(exercises)) {
  test(key + " handles five complete excursions, including an off-target rep", () => {
    const t = demo({ key, tempo: ex[4], target: ex[3] });
    assert.equal(t.reps.length, 5);
    assert.equal(t.history.length, 5);
    assert.equal(t.reps[0].rangeOK, true);
    assert.equal(t.reps[1].rangeOK, false);
    assert.ok(summary(t.reps).hit > 0);
    assert.ok(Math.abs(measure(pose(key, ex[3]), ex[2], 1.5) - ex[3]) < 0.01);
    for (const [i, r] of t.reps.entries()) {
      const samples = t.history[i];
      assert.equal(atPhase(samples, r, 0), samples[0]);
      assert.equal(atPhase(samples, r, 1), samples.at(-1));
      assert.ok(Math.abs(atPhase(samples, r, 0.5).value - r.peak) < 3);
    }
  });
}
test("fixed side, lost tracking, and jitter cannot manufacture a rep", () => {
  const t = new SetTracker({ key: "squat", target: 90, tempo: 3 });
  for (let i = 0; i < 40; i++) t.process(pose("squat", 170 + (i % 6)), i * 50, 1.5);
  for (let i = 40; i < 50; i++) t.process(pose("squat", 95), i * 50, 1.5);
  assert.ok(t.active);
  t.process([], 3500, 1.5);
  for (let i = 75; i < 100; i++) t.process(pose("squat", 175), i * 50, 1.5);
  assert.equal(t.reps.length, 0);
  assert.equal(t.skipped, 1);
  const p = pose("squat", 90);
  p[25].v = 0.1;
  assert.equal(selectSide(p, "squat", 0).quality, 0);
});
test("angular geometry respects pixel aspect ratio", () => {
  const p = pose("hinge", 90);
  const wide = p.map((pt) => ({ ...pt, x: pt.x / 2 }));
  assert.equal(measure(p, [11, 23, 25], 1.5), measure(wide, [11, 23, 25], 3));
});
test("marker follows translation, rejects occlusion and blank reference", () => {
  function patch(x, y) {
    const data = new Uint8ClampedArray(100 * 100 * 4);
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++)
        data[((y + i) * 100 + x + j) * 4 + 1] = i * i + j * j < 64 ? 230 : 10;
    return data;
  }
  const blank = new Uint8ClampedArray(40000);
  assert.throws(() => new Marker(blank, 100, 100, 40, 50));
  const m = new Marker(patch(40, 50), 100, 100, 40, 50);
  const next = m.next(patch(44, 36));
  assert.equal(next.x, 44);
  assert.equal(next.y, 36);
  assert.equal(m.next(blank), null);
});
