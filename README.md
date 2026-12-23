# Workout form checker - starter project

An MVP that records one squat rep through your webcam, extracts the pose (joint
coordinates) in the browser, and asks a Java backend whether the movement matches a
reference "correct form" sequence, with a tolerance margin for natural human variation.

## How it works

1. **Browser** - `frontend/index.html` uses Google's MediaPipe Pose Landmarker
   (runs entirely client-side, no video ever leaves your machine) to detect 33 body
   keypoints per frame from your webcam.
2. You click **Start recording**, do one rep, click **Stop & check form**. The captured
   landmark frames are sent as JSON to the backend.
3. **Java backend** (`backend/`):
   - `PoseMathService` converts raw (x, y) coordinates into joint angles (knee angle,
     hip angle) - angles are scale/position invariant, so your body size and camera
     distance don't affect the comparison.
   - `ReferenceLibrary` holds the pre-computed angle sequence for "correct" form
     (currently a hand-written placeholder for squats - see "Next steps" below).
   - `DtwScorer` aligns your sequence to the reference sequence using **Dynamic Time
     Warping** (handles you moving faster/slower than the reference), then checks each
     aligned frame against a tolerance (currently ±15°) and returns a pass/fail plus a
     percentage score.
4. The browser displays "Good form" or "Needs work" plus which joint deviated most.

## Running it

**Backend** (needs JDK 25+ and Maven installed):
```
cd backend
mvn spring-boot:run
```
This starts the API on `http://localhost:8080`.

**Frontend**: open [Form Checker](http://localhost:8080/) or the
[bar path tracker](http://localhost:8080/vbt.html) in a browser. Maven packages
both pages in Spring Boot. Use the server URL so the API and WebSocket share
the same origin. After editing the HTML, restart the Maven command.

The first pose-detection run downloads a small ML model from Google's CDN, so you'll
need an internet connection the first time.

## Public deployment

[Form Checker](https://formchecker-phi.vercel.app/) runs on Vercel with the
repository root as the project directory. The root `vercel.json` selects the
container runtime. The Dockerfile packages the two pages, `POST /api/check-form`,
the VBT endpoints and `/ws/vbt` in one Java 25 application. Keep the Vercel
build and output overrides unset. The container defaults to port 80.

The public image omits the local clinical module, dashboard and database.
The patient and report APIs have no authentication. Keep those features local
with synthetic data until access control and appropriate storage are in place.
Camera video stays in the browser. Scoring sends pose coordinates and tracking
sends wrist positions to the server. The reference squat is a demo sequence.

## Project structure

```
backend/
  src/main/java/com/formchecker/
    FormCheckerApplication.java      entry point
    model/                           data shapes (Landmark, AngleFrame, request/response)
    service/
      PoseMathService.java           coordinates -> joint angles
      DtwScorer.java                 the comparison algorithm
      ReferenceLibrary.java          loads "correct form" reference data
    controller/
      FormCheckController.java       POST /api/check-form
  src/main/resources/
    reference/squat_reference.json   placeholder reference angle sequence
frontend/
  index.html                         webcam capture + pose extraction + results UI
```

## Known limitations (this is an MVP, not the finished product)

- **The reference sequence is fabricated**, not extracted from a real video. Next real
  step: build a small offline tool that runs a demonstration video through the same
  pose-extraction + angle pipeline and saves the output as JSON - then swap it in for
  `squat_reference.json`.
- **Only one exercise** (squat) and two joints (knee, hip) are tracked. Adding a new
  exercise means adding new angle calculations to `PoseMathService` and a new reference
  JSON file - the DTW scorer doesn't need to change.
- **Camera angle assumption**: the reference and the user should be filmed from a
  similar angle (e.g. both side-on). Comparing a front-view user against a side-view
  reference will look wrong even with perfect form - this is a good thing to flag to
  the user in the UI later.
- **No accounts, no history, no video storage** - it's a single-session tool right now.

## Suggested next steps, roughly in order

1. Get this running and do a few real reps in front of your webcam - watch the
   `scorePercentage` values in the browser console/network tab and tune the tolerance
   degrees in `ReferenceLibrary` until "obviously fine" reps pass and "obviously bad"
   reps fail.
2. Build the offline reference-video processor (can reuse `PoseMathService` almost as-is
   if you extract frames from a video file with a Java video library, or do this piece
   in Python with OpenCV + MediaPipe and just export the same JSON shape).
3. Add a second exercise end to end (e.g. a bicep curl tracking elbow angle) to prove out
   the "add a new exercise" workflow.
4. Store results per user (a real database instead of nothing) so there's a history to
   build the "how to improve your form" page against - `worstJoint` and
   `worstJointAvgDeviationDegrees` in `ScoreResult` already give you the raw material
   for that page.
