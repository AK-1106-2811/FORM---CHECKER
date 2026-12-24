import { readFileSync, writeFileSync } from "node:fs";
// Evaluate the candidate models first. The release keeps only models meeting
// our exploratory minimum for development and held-out side-view balanced accuracy.
const models = JSON.parse(readFileSync("models.json"));
const data = JSON.parse(readFileSync("predictions.json"));
for (const [key, m] of Object.entries(models)) {
  const g = data.filter((r) => r.key === key && r.score != null);
  const recalls = [0, 1].map((b) => {
    const a = g.filter((r) => r.bad === b);
    return a.filter((r) => Number(r.score >= 0.5) === b).length / a.length;
  });
  if (!(m.cv >= 0.6 && (recalls[0] + recalls[1]) / 2 >= 0.6)) delete models[key];
}
console.log("Retained", Object.keys(models));
writeFileSync(
  new URL("../frontend/studio/models.js", import.meta.url),
  "// Generated using benchmark/train.py and export.mjs. See VALIDATION.md for attribution and limits.\nexport const models = " +
    JSON.stringify(models) +
    ";\n",
);
