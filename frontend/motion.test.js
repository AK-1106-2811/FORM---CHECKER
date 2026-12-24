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

import { assessForm } from "./studio/motion.js";
import { picture, referenceAngle } from "./studio/audit.js";
import { ReviewIndex, predict } from "./studio/classifier.js";
import { SignalWindow } from "./studio/signals.js";

test("manual check respects letterboxing and refuses collapsed landmarks", () => {
  assert.deepEqual(picture(600, 400, 2), { width: 600, height: 300, left: 0, top: 50 });
  assert.deepEqual(picture(600, 400, 0.5), { width: 200, height: 400, left: 200, top: 0 });
  assert.equal(
    referenceAngle(
      [
        { x: 0, y: 0 },
        { x: 0.5, y: 0 },
        { x: 0.5, y: 0.1 },
      ],
      2,
    ),
    90,
  );
  assert.equal(
    referenceAngle(
      [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 1, y: 0.5 },
      ],
      2,
    ),
    null,
  );
});

test("front split stance overrides rear visibility and respects manual side", () => {
  const p = pose("split", 171);
  for (const i of [11, 23, 25, 27]) p[i + 1] = { ...p[i], x: p[i].x - 0.17, v: 1 };
  p[27].v = 0.81;
  p[29] = { ...p[27], x: p[27].x - 0.02 };
  assert.equal(selectSide(p, "split", undefined, 1.5).s, 0);
  assert.equal(selectSide(p, "split", 1, 1.5).s, 1);
});
test("a pause and opposite sides cannot fabricate a continuous movement", () => {
  const t = new SetTracker({ key: "squat", target: 95, tempo: 3 });
  for (let i = 0; i < 10; i++) t.process(pose("squat", 170), 100 * i, 1.5);
  for (let i = 0; i < 10; i++) t.process(pose("squat", 80), 2000 + 100 * i, 1.5);
  assert.equal(t.assess(), null);
  assert.equal(t.reps.length, 0);
});
test("partial range is measurable without inventing a completed rep", () => {
  const t = new SetTracker({ key: "squat", target: 95, tempo: 3 });
  for (let i = 0; i < 20; i++) t.process(pose("squat", 145 - 3 * i), 100 * i, 1.5);
  assert.ok(t.assess());
  assert.equal(t.reps.length, 0);
});
test("sustained hip bend has frame evidence and one outlier does not trigger it", () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({
    s: 0,
    t: 100 * i,
    value: 85 + 3 * i,
    line: i === 6 ? 100 : 175,
  }));
  assert.deepEqual(assessForm("push", rows).flags, []);
  for (let i = 6; i < 13; i++) rows[i].line = 115;
  const a = assessForm("push", rows);
  assert.equal(a.flags.length, 1);
  assert.ok(a.moments[0] >= 600 && a.moments[0] <= 1200);
  assert.equal(
    assessForm(
      "push",
      rows.map((r) => ({ ...r, line: NaN })),
    ),
    null,
  );
});
test("all movement checks expose interpretable evidence for sustained deviations", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    s: 0,
    t: i * 90,
    value: 107 + i * 2,
    arm: i * 2,
    lean: i * 0.3,
    knee: 90,
    thigh: 28,
    foot: i * 0.006,
    torso: 0.35,
    line: 140,
  }));
  for (const key of Object.keys(exercises)) {
    const form = assessForm(
      key,
      key === "press" ? rows.map((r) => ({ ...r, value: r.value - 40 })) : rows,
    );
    assert.ok(form.flags.length > 0, key);
    assert.equal(form.flags.length, form.moments.length);
    assert.ok(form.moments.every((t) => t >= form.start && t <= form.end));
  }
});
test("scoring refuses stationary, unmeasurable and unsupported movements", () => {
  const window = new SignalWindow("curl", 0);
  for (let i = 0; i < 80; i++) window.add(pose("curl", 150), i * 85, 1.5);
  assert.equal(window.sample(), null);
  assert.equal(new ReviewIndex("hinge", null).finish(), null);
  assert.equal(predict({ names: ["x"], trees: [[0, 12, 0.1, 0.8]] }, {}), null);
  assert.equal(predict({ names: ["x"], trees: [[0, 12, 0.1, 0.8]] }, { x: 12 }), 0.1);
  assert.equal(predict({ names: ["x"], mean: [1], scale: [1], weights: [1], bias: 0 }, { x: 1 }), 0.5);
});
test("screening does not retain raw poses, merge pauses or score absent frames", () => {
  const s = new ReviewIndex("press", 0);
  s.model = { names: ["jointLow"], trees: [0.7] };
  for (let i = 0; i < 60; i++) s.add([], i * 90, 1.5, false);
  s.flush();
  for (let i = 0; i < 60; i++) s.add(pose("press", 80 + i * 1.5), 6000 + i * 90, 1.5, true);
  const result = s.finish();
  assert.equal(result.length, 1);
  assert.equal(result[0].flag, true);
  assert.equal("features" in result[0], false);
  assert.equal(s.current, null);
});
