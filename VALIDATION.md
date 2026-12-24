# FormChecker validation and model card

## What changed

The earlier check used five public exercise demonstrations for rep counts. This release also processed **720 video entries or frame sequences** across four sources. Of 594 source files in the form dataset, 575 had unique file hashes. After counting exact duplicates once, the new sets contain 701 recordings or sequences. Views of the same effort are correlated. They do not represent 701 people. The number of independently filmed athletes is much smaller.

| Source | Entries | Role |
|---|---:|---|
| [Exercise quality dataset V3](https://doi.org/10.17632/kgbb3yn47p.3) | 594 | Video-level form labels for squats, push-ups, curls and standing shoulder presses across side, front and diagonal views |
| [Penn Action](https://dreamdragon.github.io/PennAction/) | 80 | Separate annotated elbow and knee benchmark. No classifier training |
| [AttentiveSkel](https://www.kaggle.com/datasets/bangaji/attentiveskel-3d-weight-training-error-dataset) | 40 | Deadlift videos for hip-hinge tracking. No independent form labels used |
| [wger Smith machine](https://wger.de/api/v2/exerciseinfo/1593/) and [Bulgarian squat](https://wger.de/api/v2/exerciseinfo/1706/) | 6 | Split-squat tracking including occlusion and unsuitable camera angles. No independent form labels used |

The classifier source is Duddela Sai Prashanth et al., *A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels*, Mendeley Data V3, DOI 10.17632/kgbb3yn47p.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We used the four exercises matching the studio, removed duplicate and conflicting recordings, derived motion statistics, and trained separate review classifiers. No raw recordings ship with the product.

## Form classifier

All 594 files were processed with the Full pose model. Exact SHA-256 groups with conflicting labels were discarded in full (13 pairs). For six same-label pairs only the first occurrence was kept. This left **562 uniquely labeled clips**. IDs 001–016 supplied 376 development clips. IDs 017 and above supplied 186 evaluation clips. The primary evaluation uses the 54 unique side-view clips, matching the studio recording guide. We have not verified identities beyond the supplied IDs and exact duplicates.

We tested three classifier families, three view combinations and two sampling options per exercise. Across all candidates, 843 motion windows from 317 development clips passed the motion gate. Later windows supply 546 of those examples. The other training inputs lacked sufficient usable motion. Each final candidate uses its own selected subset. The pretrained MediaPipe landmark network was unchanged. The push-up all-view run had no front-view examples pass the horizontal body and joint visibility checks. Its input was identical to side plus diagonal. All four selected candidates used the opening windows only. Additional windows did not improve the best grouped validation result. The two active models use 73 clips in total.

Four-fold participant-grouped validation selected the best balanced accuracy for each exercise on opening side-view windows. Balanced accuracy averages the fraction of correctly flagged bad clips and the fraction of correctly unflagged good clips. The classifier threshold is 0.5. The release keeps only candidates with at least 60% balanced accuracy in both development and evaluation. Evaluation informed release selection and was seen during iteration. Treat these as exploratory estimates, not a fresh independent trial.

| Exercise | Classifier | Training views | Sample | Training windows / clips | Development balanced accuracy |
|---|---|---|---|---:|---:|
| Squat | extra trees | side + diagonal | opening only | 53 / 53 | 70.0% |
| Push-up | random forest | side + diagonal | opening only | 53 / 53 | 79.0% |
| Shoulder press | random forest | side only | opening only | 16 / 16 | 75.0% |
| Biceps curl | logistic regression | side + diagonal | opening only | 57 / 57 | 60.8% |

### Side-view evaluation

| Exercise | Scored / eligible | Correctly flagged bad | Correctly clear good | False alarms | Misses | Balanced accuracy | Released alert |
|---|---:|---:|---:|---:|---:|---:|---|
| Squat | 14 / 15 | 2 / 7 | 6 / 7 | 1 | 5 | 57.1% | Off |
| Push-up | 13 / 13 | 2 / 6 | 6 / 7 | 1 | 4 | 59.5% | Off |
| Shoulder press | 12 / 16 | 3 / 6 | 6 / 6 | 0 | 3 | 75.0% | Experimental |
| Biceps curl | 9 / 10 | 2 / 5 | 4 / 4 | 0 | 3 | 70.0% | Experimental |

A video label applies to the whole recording. A sampled interval may not contain the mistake. These metrics measure agreement with those labels, not the accuracy of naming a specific fault. Poor tracking, stationary clips and short intervals can lead to no reading. Missing readings are excluded from the rates and included in the coverage denominator. A change of one case can move these small percentages substantially. Model scores are never shown as a probability of safety.

The six exercises have separate geometric checks. These highlight visible patterns such as push-up hip alignment, curl arm swing, press extension, squat depth, split-stance movement and knee bend during a hinge. They are independent of personal angle and tempo targets. Unvalidated classifiers remain off. The existing Java API uses a separate squat reference. The original version did not have a trained video-level mistake classifier, so no directly comparable previous mistake accuracy is available.

## Projected joint angles

We compared the earlier Lite pipeline with the Full pipeline on [Penn Action sequences](https://www.kaggle.com/datasets/kaushalbora18/penn-action-dataset). Within each published train/test split, Python random seed 309 sampled 20 left/right views per exercise from sorted IDs. Development used 40 sequences. The other 40 supplied the following results. Every second source frame was evaluated using an assumed 24 fps clock. The near anatomical side was fixed by the facing label. The reference is the internal 2D angle between three visible annotated pixel locations. Mean absolute error and the 90th percentile use only paired readings.

| Joint | Paired frames | Mean error before → now | 90th percentile before → now | Coverage before → now |
|---|---:|---:|---:|---:|
| Squat knee | 718 | 17.75° → 13.01° | 45.21° → 29.62° | 788/1,033 → 797/1,033 |
| Push-up elbow | 143 | 15.29° → 13.37° | 32.82° → 31.51° | 164/352 → 156/352 |

Elbow coverage fell. These readings do not validate 3D joint angles, automatic side selection, other exercises or retry results. Errors can still be large, especially with occlusion and out-of-plane motion. Native CPU pose extraction and browser WebAssembly may produce different traces. The JS tracker runs on both sets of traces.

## Browser and regression checks

The six-exercise Chrome upload run reached review for a weighted squat (2 reps), shoulder press (1), deadlift (1), wger split squat (6), kettlebell push-up (5) and curl (4). This check exercises the user interface. Only the original Wikimedia examples have reference counts. The squat and push-up required the fallback pass. It runs only for interrupted uploads with no complete rep and keeps a result only if it recovers a complete rep with fewer lost frames. Machine-learned alerts stay off on a fallback. A three-point right-angle interaction returned 90° in the manual tool. That is a geometry check, not an anatomical validation.

See [the benchmark instructions](benchmark/README.md) to reproduce the training and evaluation. The original five-video observations below document the previous build.

## Historical five-clip reference

Five public workout videos were reviewed visually using timestamped frames, then processed with the browser's MediaPipe model and the same SetTracker used by the studio. Reference counts include only a full cycle from the configured start through the movement and back. The videos are linked for reproducibility and are not included in this release.

| Source on Wikimedia Commons | Mode | Visually counted cycles | Detected | Excluded frames |
|---|---|---:|---:|---:|
| [Weighted squat](https://commons.wikimedia.org/wiki/File:Squat_-_exercise_demonstration_video.webm) | Bodyweight squat | 2 | 2 | 8 / 86 |
| [Barbell back squat](https://commons.wikimedia.org/wiki/File:Barbell_back_squat_exercise_demonstration.webm) | Bodyweight squat | 4 | 4 | 0 / 168 |
| [Kettlebell crush grip push-up](https://commons.wikimedia.org/wiki/File:Kettlebell_crush_grip_push-up.webm) | Push-up | 5 | 5 | 14 / 104 |
| [Shoulder press](https://commons.wikimedia.org/wiki/File:Shoulder_press_-_exercise_demonstration_video.webm) | Shoulder press | 1 | 1 | 2 / 83 |
| [Deadlift](https://commons.wikimedia.org/wiki/File:Deadlift_-_exercise_demonstration_video.webm) | Hip hinge | 1 | 1 | 1 / 89 |

The squat modes measure knee motion independently of external load. The press clip includes portions of three upward efforts but only one full bent–extended–bent sequence. The deadlift clip shows two lifts from the floor but only one complete standing–hinged–standing cycle. Counting lockouts instead would produce a different result. The press and hinge examples illustrate why a clip should include the full starting and ending positions.
