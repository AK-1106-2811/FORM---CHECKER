import { ReviewIndex } from "./classifier.js";
import { $, icon, header, expand, metric } from "./ui.js";
import { SetTracker, exercises, summary, clamp } from "./motion.js";
import { Vision } from "./camera.js";
import { draw } from "./draw.js";
import { pose, photo, demo } from "./demo.js";
import { showReview, showHistory, stopReplay } from "./review.js";
header();
const video = $("video"),
  canvas = $("overlay"),
  cfg = { key: "squat", goal: 8, target: 95, tempo: 3, side: null };
let facing = "user",
  mirror = true,
  layers = true,
  session = null,
  lastFrame,
  source,
  paused = false;
const voice = $("voice");
voice.disabled = !("speechSynthesis" in window);
if (voice.disabled) voice.title = "Speech unavailable in this browser";
function speak(text) {
  if (voice.checked && source === "camera") {
    speechSynthesis.cancel();
    const phrase = new SpeechSynthesisUtterance(text);
    phrase.lang = "en-US";
    speechSynthesis.speak(phrase);
  }
}
function modal(title, html) {
  $("dialogTitle").textContent = title;
  $("content").innerHTML = html;
  $("modal").showModal();
}
$("close").onclick = () => $("modal").close();
$("prefs").onclick = () => {
  modal(
    "Tracking settings",
    `<div class="line"><label for="cam">Camera</label><select id="cam"><option value="user">Front camera</option><option value="environment">Rear camera</option></select></div>
 <div class="line"><label for="side">Working side</label><select id="side"><option value="">Auto</option><option value="0">Left</option><option value="1">Right</option></select></div>
 <div class="line"><label for="mirror">Mirror front camera</label><input type="checkbox" id="mirror" role="switch"></div>
 <p>Auto picks the more visible side. Choose left or right from the athlete’s perspective for single-sided movements.</p><p>Changes apply to the next set.</p>`,
  );
  $("cam").value = facing;
  $("cam").onchange = (e) => (facing = e.target.value);
  $("side").value = cfg.side ?? "";
  $("side").onchange = (e) => (cfg.side = e.target.value === "" ? null : +e.target.value);
  $("mirror").checked = mirror;
  $("mirror").onchange = (e) => (mirror = e.target.checked);
};
$("guide").onclick = () =>
  modal(
    "Camera setup",
    `<h3>01 &nbsp; Film from the side</h3><p>Place a stable camera at hip height. Show one person in good light, including hands and feet. Avoid a wide-angle lens.</p>
<h3>02 &nbsp; ${exercises[cfg.key][0]}</h3><p>${exercises[cfg.key][5]} Hold the start for a second before each set. Tracking starts automatically.</p>
<h3>03 &nbsp; Set personal targets</h3><p>The angle is the inside angle at the joint. A straight limb is 180°. Aim at or below your chosen angle, or at or above it for presses. Tempo measures movement time excluding rests. The adjustable defaults are examples, not safety limits.</p>
<h3>04 &nbsp; Review your set</h3><p>Choose a side-view clip up to 5 minutes or use your camera. The camera ends at the rep goal. Clips run to the end or 50 reps. Compare repetitions with the overlay and save measurements locally. Technique checks highlight visible patterns separately from your personal targets. They can miss mistakes and depend on the camera angle. No video is stored.</p>
<p>2D measurements depend on camera angle. This tool cannot evaluate injuries or certify safe form.</p>`,
  );
$("exercise").innerHTML = Object.entries(exercises)
  .map(([k, e]) => `<option value="${k}">${e[0]}</option>`)
  .join("");
function limits(k) {
  return k === "goal"
    ? [1, 50, 1]
    : k === "tempo"
      ? [1, 10, 0.5]
      : cfg.key === "press"
        ? [135, 175, 5]
        : [40, 135, 5];
}
function goals() {
  $("goals").innerHTML = [
    ["goal", "Rep target", "target"],
    ["target", exercises[cfg.key][1] + " angle", "ruler"],
    ["tempo", "Tempo / rep", "timer"],
  ]
    .map(
      ([k, name, i]) =>
        `<div class="line"><span class="flex">${icon(i)}${name}</span><div class="steppers"><button data-key="${k}" data-dir="-1" aria-label="Decrease ${name}">${icon("minus")}</button><b id="num-${k}"></b><button data-key="${k}" data-dir="1" aria-label="Increase ${name}">${icon("plus")}</button></div></div>`,
    )
    .join("");
  update();
}
function update() {
  for (const k of ["goal", "target", "tempo"]) {
    const [lo, hi] = limits(k),
      el = $("num-" + k);
    el.textContent = k === "goal" ? cfg[k] : k === "target" ? cfg[k] + "°" : cfg[k].toFixed(1) + "s";
    el.previousElementSibling.disabled = cfg[k] <= lo;
    el.nextElementSibling.disabled = cfg[k] >= hi;
  }
  metrics();
}
$("goals").onclick = (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const { key, dir } = button.dataset;
  const [lo, hi, step] = limits(key);
  cfg[key] = clamp(cfg[key] + step * Number(dir), lo, hi);
  update();
};
function metrics(reps = [], frame) {
  const m = summary(reps);
  $("metrics").innerHTML =
    metric("Repetitions", m.count, "/ " + cfg.goal, "repeat-2") +
    metric(
      exercises[cfg.key][1] + " angle",
      frame?.value != null ? frame.value + "°" : "—",
      "",
      "activity",
    ) +
    metric("Avg. tempo", m.count ? m.tempo.toFixed(1) : "—", "s / rep", "timer") +
    metric("On target", m.count ? Math.round((m.hit / m.count) * 100) + "%" : "—", "", "crosshair");
}
function configure(key, settings = {}) {
  Object.assign(cfg, { key, target: exercises[key][3], tempo: exercises[key][4] }, settings);
  $("exercise").value = key;
  goals();
  paint();
}
$("exercise").onchange = (e) => configure(e.target.value);
function paint() {
  const example = !session,
    still = example && cfg.key === "squat";
  $("photo").hidden = !still;
  const frame = example
    ? { points: still ? photo : pose(cfg.key, exercises[cfg.key][3]), ratio: 1.5, s: 0 }
    : lastFrame;
  draw(canvas, layers || (example && !still) ? frame : null, {
    key: cfg.key,
    cover: still,
    photo: still,
    flip: session?.flip,
    labels: layers,
  });
}
new ResizeObserver(paint).observe(canvas);
$("layers").onclick = () => {
  layers = !layers;
  $("layers").setAttribute("aria-pressed", layers);
  paint();
};
$("expand").onclick = () => expand($("stage"));
function view(name) {
  stopReplay();
  if (name !== "review") $("review").replaceChildren();
  for (const id of ["studio", "history", "review"]) $(id).hidden = name !== id;
  $("trainNav").classList.toggle("selected", name !== "history");
  $("historyNav").classList.toggle("selected", name === "history");
  window.scrollTo(0, 0);
}
function home(settings) {
  if (location.hash === "#history") history.replaceState(null, "", "#studio");
  view("studio");
  configure(settings?.key ?? cfg.key, settings);
}
function review(tracker, kind, reason = "", clip) {
  view("review");
  showReview(tracker, kind, home, reason, clip);
}
function route() {
  if (session) stop();
  if (location.hash === "#history") {
    view("history");
    showHistory(home, review);
  } else home();
}
window.addEventListener("hashchange", route);
$("trainNav").onclick = (e) => {
  if (!session) {
    e.preventDefault();
    home();
  }
};
$("historyNav").onclick = (e) => {
  if (location.hash === "#history") {
    e.preventDefault();
    route();
  }
};
$("demo").onclick = () => review(demo({ ...cfg, side: null }), "demo");
function ui(active) {
  $("setup").hidden = $("demo").hidden = $("view").hidden = $("guide").hidden = active;
  $("live").hidden = $("cue").hidden = $("endFull").hidden = !active;
  $("stage").classList.toggle("running", active);
  $("progress").hidden = !active || source !== "clip";
  $("status").textContent = active ? (source === "clip" ? "Local video" : "Camera") : "Example pose";
  $("prefs").disabled = active;
  if (!active) {
    $("error").hidden = true;
    metrics();
  }
  paint();
}
function stop() {
  const prev = session;
  if (!prev) return;
  session = null;
  lastFrame = null;
  prev.resume?.();
  cancelAnimationFrame(prev.raf);
  prev.vision.close();
  video.pause();
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  video.removeAttribute("src");
  video.load();
  video.hidden = true;
  if (prev.url) URL.revokeObjectURL(prev.url);
  window.speechSynthesis?.cancel();
  prev.lock?.release().catch(() => {});
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $("stage").classList.remove("expanded");
  ui(false);
  return prev;
}
function fail(message) {
  stop();
  $("error").hidden = false;
  $("error").textContent = message;
}
function restoreFirst(run) {
  if (!run.first) return;
  const retry = run.tracker;
  const prior = run.first.tracker;
  if (!retry.reps.length || retry.lost / retry.frames >= prior.lost / prior.frames) {
    run.tracker = prior;
    run.index = run.first.index;
  }
  run.first = null;
}
function finish(reason = "") {
  if (session?.first) restoreFirst(session);
  const prev = stop();
  if (!prev) return;
  prev.tracker.screen = prev.tracker.lite ? null : prev.index.finish();
  if (prev.tracker.reps.length || prev.tracker.assess())
    review(prev.tracker, source, reason, prev.file);
  else if (prev.running)
    fail(
      reason ||
        "No complete reps detected. Start from the rest position and keep the working side visible. Try the demo or check the setup guide.",
    );
}
$("end").onclick = $("endFull").onclick = () => finish();
$("pause").onclick = () => {
  if (!session?.running) return;
  paused = !paused;
  if (source === "camera") {
    session.tracker.reset();
    session.index.flush();
  }
  $("pause").textContent = paused ? "Resume" : "Pause";
  if (paused) {
    video.pause();
    $("cue").textContent = source === "clip" ? "Analysis paused" : "Paused · Restart from rest";
    $("phase").textContent = "Paused";
  } else if (source === "clip") session.resume?.();
  else video.play().catch(() => fail("Playback interrupted. Try another clip."));
};
function report(run, r) {
  const { reps } = run.tracker;
  lastFrame = r.points ? r : null;
  paint();
  $("phase").textContent = r.phase;
  $("signal").textContent = r.quality ? Math.round(r.quality * 100) + "%" : "—";
  if (r.completed) {
    run.until = performance.now() + (r.completed.form?.flags?.length ? 3200 : 1400);
    const feedback = r.completed.form?.flags[0] ?? r.completed.cue;
    run.feedback = "Rep " + reps.length + " · " + feedback;
    speak(reps.length + ". " + feedback);
  }
  $("cue").textContent = r.quality && performance.now() < run.until ? run.feedback : r.hint;
  $("message").textContent = run.feedback ?? exercises[cfg.key][5];
  $("big").innerHTML = reps.length + " <small>/ " + cfg.goal + "</small>";
  $("goal").value = reps.length;
  metrics(reps, r);
  if (reps.length >= (source === "clip" ? 50 : cfg.goal))
    finish(source === "clip" ? "Reached the 50-rep clip limit." : "");
}
function analyze(run, result, t) {
  const r = run.tracker.process(result.points, t * 1000, video.videoWidth / video.videoHeight);
  run.index.add(result.points, t * 1000, video.videoWidth / video.videoHeight, !!r.quality);
  if (result.multiple) r.hint = "One athlete at a time";
  if (!result.points.length && !result.multiple) r.hint = "Step into view";
  report(run, r);
}
// Analyze at exact media times. Slow devices take longer instead of skipping reps.
async function scanClip(run) {
  try {
    for (let i = 0; i / 12 < video.duration; i++) {
      if (paused) await new Promise((resolve) => (run.resume = resolve));
      if (session !== run) return;
      const t = i / 12;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Seek timed out")), 10000);
        video.onseeked = () => {
          clearTimeout(timer);
          resolve();
        };
        video.currentTime = t;
      });
      if (session !== run) return;
      const result = await run.vision.run(video, Math.round(t * 1000));
      if (session !== run) return;
      if (paused) await new Promise((resolve) => (run.resume = resolve));
      if (session !== run) return;
      analyze(run, result, t);
      if (session !== run) return;
      $("progress").value = t / video.duration;
      $("status").textContent =
        (run.first ? "Checking again · " : "Analyzing · ") +
        Math.round((100 * t) / video.duration) +
        "%";
    }
    if (session !== run) return;
    const tracker = run.tracker;
    if (
      !run.first &&
      !tracker.reps.length &&
      tracker.frames >= 12 &&
      tracker.lost > tracker.frames * 0.15 &&
      tracker.lost < tracker.frames
    ) {
      run.first = { tracker, index: run.index };
      run.tracker = new SetTracker(cfg);
      run.tracker.lite = true;
      run.index = new ReviewIndex(null, null);
      run.vision.close();
      run.vision = new Vision();
      $("status").textContent = "Checking again";
      $("message").textContent = "Tracking dropped. Retrying with a second pose model.";
      $("progress").value = 0;
      await run.vision.init(true);
      if (session === run) return scanClip(run);
      return;
    }
    finish();
  } catch {
    if (session === run && run.first) {
      run.tracker = run.first.tracker;
      run.index = run.first.index;
      run.first = null;
      finish();
      return;
    }
    if (session === run)
      fail("Could not decode this clip. Try a local MP4 or WebM with a seekable timeline.");
  }
}
async function tick(run) {
  if (session !== run) return;
  if (!paused && video.ended) {
    finish();
    return;
  }
  if (!paused && video.readyState >= 2 && video.currentTime > run.prev + 0.001) {
    const t = video.currentTime;
    run.prev = t;
    if (t > 300) {
      finish("Reached the five-minute limit.");
      return;
    }
    try {
      const result = await run.vision.run(video, Math.round(t * 1000));
      if (session !== run) return;
      if (!paused) analyze(run, result, t);
    } catch {
      if (session === run) fail("Tracking stopped. Check the camera and retry.");
      return;
    }
  }
  if (session === run) run.raf = requestAnimationFrame(() => tick(run));
}
async function begin(file) {
  if (session) return;
  source = file ? "clip" : "camera";
  paused = false;
  const run = (session = {
    vision: new Vision(),
    tracker: new SetTracker(cfg),
    index: new ReviewIndex(cfg.key, cfg.side),
    prev: -1,
    flip: !file && mirror && facing === "user",
    file,
  });
  $("error").hidden = true;
  $("goal").max = cfg.goal;
  $("goal").value = 0;
  $("progress").value = 0;
  $("liveTitle").textContent = exercises[cfg.key][0];
  $("cue").textContent = "Loading pose model…";
  $("big").textContent = "0";
  $("phase").textContent = "Setup";
  $("signal").textContent = "—";
  $("message").textContent = file ? "Opening local clip…" : "Allow camera access to begin.";
  $("pause").disabled = true;
  $("pause").textContent = "Pause";
  $("end").textContent = "Cancel";
  ui(true);
  try {
    const init = run.vision.init();
    init.catch(() => {});
    if (file) {
      run.url = URL.createObjectURL(file);
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = reject;
        video.src = run.url;
      });
      if (!Number.isFinite(video.duration) || video.duration > 300 || !video.videoWidth)
        throw Error("clip");
    } else {
      if (!navigator.mediaDevices) throw Error("camera");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facing }, width: { ideal: 960 }, height: { ideal: 720 } },
      });
      if (session !== run) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks()[0].onended = () => {
        if (session === run) finish("Camera disconnected.");
      };
      video.srcObject = stream;
    }
    await init;
    if (session !== run) return;
    video.style.transform = run.flip ? "scaleX(-1)" : "none";
    video.hidden = false;
    if (!file) await video.play();
    if (session !== run) return;
    run.running = true;
    $("end").textContent = "Finish set";
    $("pause").disabled = false;
    if (!file) speak("Ready. Hold your starting position.");
    navigator.wakeLock
      ?.request("screen")
      .then((lock) => {
        if (session === run) run.lock = lock;
        else lock.release();
      })
      .catch(() => {});
    if (file) scanClip(run);
    else tick(run);
  } catch (e) {
    if (session === run)
      fail(
        file
          ? "Could not open the video or model. Choose a supported MP4 or WebM up to five minutes long."
          : e.name === "NotAllowedError"
            ? "Camera access is off. Allow it in site settings, or analyze a video instead."
            : "Camera or model unavailable. Close other camera apps and retry, or analyze a video.",
      );
  }
}
$("start").onclick = () => begin();
$("upload").onclick = () => $("file").click();
$("file").onchange = (e) => {
  const file = e.target.files[0];
  if (file) begin(file);
  e.target.value = "";
};
window.addEventListener("pagehide", () => stop());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && session?.running && !paused) $("pause").click();
});
route();
