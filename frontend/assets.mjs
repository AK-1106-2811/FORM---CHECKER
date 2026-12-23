import { readFileSync, copyFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const out = "studio/vendor/";
mkdirSync(out, { recursive: true });
const src = "node_modules/";
function copy(path, dest) {
  copyFileSync(src + path, out + dest);
}
const mp = "@mediapipe/tasks-vision/";
for (const file of [
  "LICENSE",
  "NOTICE",
  "vision_bundle.mjs",
  "wasm/vision_wasm_internal.js",
  "wasm/vision_wasm_internal.wasm",
]) {
  copy(mp + file, file.split("/").pop());
}
copy("@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", "inter.woff2");
copy("@fontsource/barlow-condensed/files/barlow-condensed-latin-700-italic.woff2", "display.woff2");
for (const pkg of ["@fontsource-variable/inter", "@fontsource/barlow-condensed", "lucide-static"]) {
  copy(pkg + "/LICENSE", pkg.split("/").pop() + "-license.txt");
}
const icons =
  "activity scan-line chart-no-axes-column history settings-2 camera video upload cloud-upload circle-help chevron-down chevron-left chevron-right chevron-up arrow-up-right arrow-left arrow-right plus minus volume-2 volume-x mic maximize minimize scan-eye person-standing target timer gauge bone dumbbell play pause square x check circle-check clock-3 trash-2 download rotate-ccw refresh-cw list-filter flip-horizontal-2 switch-camera aperture triangle-alert crosshair lock-keyhole shield-check info eye eye-off layers-2 waves audio-lines ruler move-diagonal-2 zap repeat-2 chart-spline bookmark focus circle-dot circle-play sliders-horizontal scan-face expand camera-off bolt footprints undo-2 save settings chart-line".split(
    " ",
  );
const symbols = icons.map((k) => {
  const svg = readFileSync(src + "lucide-static/icons/" + k + ".svg", "utf8");
  return (
    '<symbol id="' +
    k +
    '" viewBox="0 0 24 24">' +
    svg.split(/<svg[^>]*>/)[1].split("</svg>")[0] +
    "</symbol>"
  );
});
writeFileSync(
  out + "icons.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join("") + "</svg>",
);
const model = process.env.POSE_FILE
  ? readFileSync(process.env.POSE_FILE)
  : Buffer.from(
      await (
        await fetch(
          "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        )
      ).arrayBuffer(),
    );
if (
  createHash("sha256").update(model).digest("hex") !==
  "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"
)
  throw Error("Unexpected pose model");
writeFileSync(out + "pose.task", model);
