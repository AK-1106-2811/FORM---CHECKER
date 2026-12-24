# FormChecker

[Training studio](https://formchecker-phi.vercel.app/) · [Bar path](https://formchecker-phi.vercel.app/vbt.html) · [Video validation notes](VALIDATION.md)

FormChecker measures how closely repetitions match your own movement and timing targets. The studio works with a camera or a local video. Select **Try demo set** for a simulated session without granting device access.

## How to record a set

1. Select a squat, split squat, hip hinge, push-up, biceps curl or shoulder press. Choose your rep count, target angle and seconds per repetition. The suggested targets illustrate the controls. They are not recommendations for an individual.
2. Use a fixed side view in good light with only one person in frame. Keep the working joints visible. For split squats, put the working leg toward the camera. In Settings, choose a camera and a working side or let the tracker select the clearer side.
3. Hold the starting position for a second and complete a full return for each rep. Live tracking ends at the rep goal or after five minutes. For a clip, use a seekable, browser-supported video up to five minutes. Analysis stops after 50 reps. Processing can take longer than playback.
4. Select a rep in the breakdown. Scrub the replay, compare another rep at the same phase, or make that rep your next target. Clips can show original frames beneath the overlay during review. Save the numbers in this browser or export CSV. Leaving review releases the replay.
5. For bar tracking, choose a known length in the plane of the lift. Select its ends, then choose a high-contrast marker on the bar. Wrist midpoint mode estimates the path when a marker is unavailable. Loss of tracking requires recalibration. A rise is counted after at least 5 cm and three upward samples, followed by a reversal or a 300 ms pause. Export the trace before starting another set.

## Reviewing technique

The studio separates rep targets, movement observations and experimental model alerts. See [evaluation and training](VALIDATION.md) for exercise coverage, error measurements, exclusions and source attribution.

- Select a highlighted rep to see the measured movement. Choose **View** beside a cue to jump to the corresponding frame. The set summary describes the longest continuous view. Shorter individual reps can have different findings.
- For an uploaded clip, pause the replay and choose **Check angle**. Mark the three joint centers in order. The studio shows your measurement beside the tracked estimate. Manual values remain separate from automatic scores. The last comparison for each rep is included when you save or export the set.
- If an upload has repeated gaps and no complete rep, the studio can retry with a second pose model. The second pass replaces the first only when it recovers full reps with fewer excluded frames. Camera sessions use the primary model.
- If tracking only captures part of a movement, the review shows the measured interval without adding a repetition. Use the original recording to check whether a missing endpoint made the movement look short.
- The model learns from labels assigned to whole videos. Alerts are prompts to examine a time interval. A missed alert does not imply good form. Numerical cues are separate motion checks and remain available without a classifier.

## Measurement and privacy

The browser runs [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js) in a worker when supported. The studio uses aspect-correct 2D angles, time-based smoothing, a locked working side and separate start and return thresholds. Gaps longer than 480 ms reset a partial repetition. A target hit requires both range and time. Consistency is 100 times one minus the coefficient of variation of rep duration, bounded to 0–100. It does not rate movement safety.

The studio processes camera and file frames locally. It holds pose samples in memory for replay. Saving a set writes measurements to local storage on this browser profile. History is visible to anyone using that profile. Voice cues use the device's speech service. The bar tool sends calibration and selected point coordinates over a same-origin WebSocket to Spring Boot. Camera footage and clips are never uploaded. The initial example uses an AI-generated photo with precomputed pose points. Simulated demos use the same rep detector as camera sessions.

The legacy Java squat comparison endpoint remains for compatibility. Its handwritten reference is separate from the studio. The public container excludes the clinical module, database and patient dashboard. Keep the unauthenticated clinical prototype local with synthetic data.

## Run and test

Use Node 24, JDK 25 and Maven 3.9. Run these commands from the repository root.

```sh
cd frontend
npm ci --ignore-scripts
npm run assets
npm test
cd ../backend
mvn spring-boot:run
```

Open [localhost](http://localhost:8080). Maven copies the static assets during the build. On another device, use HTTPS for camera access. A clean build requires registry access and downloads of two pose models. Both model digests are checked during the build. Bundled software notices and font licenses are copied into the vendor directory.

## Production

Vercel builds the root Dockerfile on the container preset using the main branch of form_checker. Leave build and output overrides unset. The asset stage installs locked dependencies, downloads the models and runs the motion tests. The Maven stage packages the frontend and the public backend in one Java service. The default container port is 80. The FORM---CHECKER repository is a separate mirror and does not automatically receive future commits.
