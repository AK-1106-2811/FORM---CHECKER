# FormChecker validation notes

## Real footage

Five public workout videos were reviewed visually using timestamped frames, then processed with the browser's MediaPipe model and the same SetTracker used by the studio. Reference counts include only a full cycle from the configured start through the movement and back. The videos are linked for reproducibility and are not included in this release.

| Source on Wikimedia Commons | Mode | Visually counted cycles | Detected | Excluded frames |
|---|---|---:|---:|---:|
| [Weighted squat](https://commons.wikimedia.org/wiki/File:Squat_-_exercise_demonstration_video.webm) | Bodyweight squat | 2 | 2 | 8 / 86 |
| [Barbell back squat](https://commons.wikimedia.org/wiki/File:Barbell_back_squat_exercise_demonstration.webm) | Bodyweight squat | 4 | 4 | 0 / 168 |
| [Kettlebell crush grip push-up](https://commons.wikimedia.org/wiki/File:Kettlebell_crush_grip_push-up.webm) | Push-up | 5 | 5 | 14 / 104 |
| [Shoulder press](https://commons.wikimedia.org/wiki/File:Shoulder_press_-_exercise_demonstration_video.webm) | Shoulder press | 1 | 1 | 2 / 83 |
| [Deadlift](https://commons.wikimedia.org/wiki/File:Deadlift_-_exercise_demonstration_video.webm) | Hip hinge | 1 | 1 | 1 / 89 |

The squat modes measure knee motion independently of external load. The press clip includes portions of three upward efforts but only one full bent–extended–bent sequence. The deadlift clip shows two lifts from the floor but only one complete standing–hinged–standing cycle. Counting lockouts instead would produce a different result. The press and hinge examples illustrate why a clip should include the full starting and ending positions.

### Reproduce

1. Use the original WebM on each file page. Open the studio on a desktop browser that supports VP9 and WebAssembly. Select the indicated exercise with automatic side selection and default targets.
2. Choose Analyze video. The studio seeks to sample times 1/12 second apart using the clip timeline. It may process slower than real time. Inspect the rep breakdown, excluded frames, pose overlay and original video. The weighted squat and push-up were additionally tested through the file picker and set review.
3. For a manual comparison, count movements between returns to the start. Inspect partial actions at the beginning and end separately. Review individual turning points when the visibility warning appears. Counts are independent of whether a rep reached a personal timing or angle target.

### What this supports

The count matched the manual full-cycle count in each of these five examples. This is a small development check, not an independent accuracy study. Detections may be missed, added or paired differently in other footage. The 25 rejected samples across 530 frames may include turning points. The lowest or highest observed angle can therefore underestimate movement range. Visibility measures landmark confidence and does not quantify joint-angle error.

Split squats and curls have synthetic coverage only. No calibrated joint-angle, velocity-sensor or live-camera benchmark was performed. Future validation should compare against independent frame annotations, held-out users and synchronized calibrated instruments, with separate results by exercise, camera placement, lighting and occlusion. Do not use the scores to infer injury risk or medical suitability.

## Regression coverage

The nine Node tests exercise all six movement models, incomplete motion, dropped tracking, jitter, image aspect ratio, marker displacement, marker loss and low-contrast selection. The packaged Java application was tested with synthetic scoring requests and a calibrated WebSocket trace. A 10-pixel rise over 100 ms at 200 pixels per metre produced 0.5 m/s. Four rising intervals followed by a stationary interval produced one completed phase. The deployed frontend, pose runtime and model assets are checked separately.
