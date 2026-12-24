import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
export async function loadModel(lite = false) {
  const files = await FilesetResolver.forVisionTasks(new URL("./vendor", import.meta.url).href);
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: {
      modelAssetPath: new URL(lite ? "./vendor/pose-lite.task" : "./vendor/pose.task", import.meta.url)
        .href,
      delegate: "CPU",
    },
    runningMode: "VIDEO",
    numPoses: 2,
    minPoseDetectionConfidence: 0.55,
    minTrackingConfidence: 0.55,
  });
}
export function infer(model, source, t) {
  const poses = model.detectForVideo(source, t).landmarks;
  if (poses.length !== 1) return { points: [], multiple: poses.length > 1 };
  // Discard face details and unused finger points before building any replay.
  return {
    points: poses[0].map(({ x, y, visibility }, i) =>
      i < 11 || (i > 16 && i < 23) ? null : { x, y, v: visibility ?? 1 },
    ),
  };
}
