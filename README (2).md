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

**Backend** (needs JDK 17+ and Maven installed):
```
cd backend
mvn spring-boot:run
```
This starts the API on `http://localhost:8080`.

**Frontend**: just open `frontend/index.html` directly in a browser (Chrome recommended
for webcam + WebAssembly support). No build step needed for the MVP.

The first pose-detection run downloads a small ML model from Google's CDN, so you'll
need an internet connection the first time.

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

## Feature: Velocity-Based Training (VBT) & bar path

**Frontend:** open `frontend/vbt.html`. Click "1. Click plate top, then bottom" and click
two points on screen spanning a known real-world object (defaults to a 0.45 m plate),
enter the real-world size, click "2. Send calibration", then "Start tracking" and lift.
The trail is neon green while the bar stays within the horizontal tolerance
(`HORIZONTAL_TOLERANCE_PIXELS` in the script, currently 40px) of its starting x-position,
and turns red when it drifts past that. The white dot is your center of gravity (hip
landmark midpoint).

**Backend pieces** (`backend/.../vbt/`):
- `VbtPhysicsUtils` - pure math, zero Spring dependencies: pixel-to-meter conversion,
  velocity calculation with division-by-zero/stale-frame guards, and the sticking-point
  finder (interior local minimum of a rep's concentric velocity samples).
- `VbtTrackingService` - thread-safe per-session state machine (one lock per session,
  not a global lock) that classifies each frame as eccentric/concentric/idle, and emits
  a `RepSummary` the moment a concentric phase ends.
- `VbtWebSocketHandler` / `VbtWebSocketConfig` - the live `/ws/vbt` socket. Every inbound
  frame gets a `VelocityResult` back; a completed rep also gets a `RepSummary`.
- `VbtCalibrationController` - `POST /api/vbt/calibrate`, `POST /api/vbt/session/{id}/reset`,
  `GET /api/vbt/session/{id}/status`.

**Known limitation:** there's no dedicated barbell-detection model here - the "bar"
position is approximated as the midpoint of the two wrist landmarks, which is a
reasonable stand-in for most bar/dumbbell movements but will be off for exercises
where the hands don't track the load directly.

## Feature: Clinical ROM & PT report generator

**Frontend:** open `frontend/clinician-dashboard.html`, type a patient ID, click
"Load sessions" (there won't be any until you create some - see below), and
"Download PDF report" to get the generated PDF.

Create some test data with curl before you have a real capture pipeline feeding this:
```bash
curl -X POST http://localhost:8080/api/patients/patient-042/sessions \
  -H "Content-Type: application/json" \
  -d '{"exerciseType":"Knee flexion","sessionDate":"2026-09-01","maxFlexionAngleDegrees":118.5,"maxExtensionAngleDegrees":4.0,"repCount":12}'

curl -X POST http://localhost:8080/api/patients/patient-042/sessions/1/asymmetry-logs \
  -H "Content-Type: application/json" \
  -d '{"jointName":"knee","leftValueDegrees":118.5,"rightValueDegrees":102.0,"loadShiftEvent":true}'
```
(the `1` in the second URL is the `id` returned by the first call's response body)

**Backend pieces** (`backend/.../clinical/`):
- `entity/PatientSession`, `entity/AsymmetryLog` - JPA entities, backed by a file-based
  H2 database at `backend/data/formchecker.mv.db` (created automatically on first run).
  Browse it directly at `http://localhost:8080/h2-console` while the backend is running
  (JDBC URL `jdbc:h2:file:./data/formchecker`, user `sa`, blank password).
- `service/ReportGenerationService` - builds the PDF with OpenPDF, writing straight onto
  the given `OutputStream` rather than buffering the whole document in memory.
- `controller/ReportController` - `GET /api/reports/download/{patientId}` streams the
  PDF as an attachment. Checks the patient exists *before* the streaming response starts,
  so a missing patient cleanly returns 404 instead of a broken download.
- `controller/PatientSessionController` - create/list sessions, log asymmetry events.
- `exception/GlobalExceptionHandler` - consistent JSON error bodies, never a raw stack trace.

**Not included, and genuinely needed before this touches a real patient:** authentication
and authorization (right now anyone who can reach the API and knows a patientId can pull
that patient's report), encryption at rest for the database, and an audit log of who
accessed which report when. These are flagged inline in `ReportController` too.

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
