import { $, header, metric, download, expand } from "./ui.js";
import { Marker } from "./marker.js";
import { Vision } from "./camera.js";
import { visible } from "./motion.js";
header(true);
const video = $("video"),
  canvas = $("trace"),
  ctx = canvas.getContext("2d"),
  buffer = document.createElement("canvas"),
  b = buffer.getContext("2d", { willReadFrequently: true });
let scale = [],
  template,
  ppm,
  run,
  trail = [],
  rows = [],
  peaks = [],
  startX,
  drift = 0,
  velocity = 0,
  opening = false;
const marker = () => $("mode").value === "marker";
const cue = (text) => ($("cue").textContent = text);
$("prefs").onclick = () => $("options").showModal();
$("close").onclick = () => $("options").close();
$("expand").onclick = () => expand($("stage"));
function metrics() {
  $("metrics").innerHTML =
    metric("Vertical speed", velocity.toFixed(2), "m/s", "gauge") +
    metric("Max drift", (100 * drift).toFixed(1), "cm", "move-diagonal-2") +
    metric("Upward phases", peaks.length, "", "repeat-2") +
    metric(
      "Peak speed",
      rows.length ? Math.max(0, ...rows.map((r) => r[3])).toFixed(2) : "—",
      "m/s",
      "zap",
    );
  $("summary").textContent = peaks.length
    ? "Peak speed by upward phase · " +
      peaks.map((p, i) => "#" + (i + 1) + "  " + p.toFixed(2) + " m/s").join("   /   ")
    : "The line follows your selected point. Drift is horizontal distance from the start. An upward phase requires at least 5 cm of rise.";
}
function render() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  canvas.width = w * 2;
  canvas.height = h * 2;
  ctx.scale(2, 2);
  const k = Math.min(w / buffer.width, h / buffer.height);
  const pos = (p) => [p.x * k + (w - buffer.width * k) / 2, p.y * k + (h - buffer.height * k) / 2];
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#c0fc54";
  ctx.fillStyle = "#c0fc54";
  const path = (pts) => {
    ctx.beginPath();
    pts.forEach((p) => ctx.lineTo(...pos(p)));
    ctx.stroke();
  };
  const dot = (p) => {
    ctx.beginPath();
    ctx.arc(...pos(p), 5, 0, 7);
    ctx.fill();
  };
  if (startX != null) {
    ctx.strokeStyle = "#fffa";
    ctx.setLineDash([6, 6]);
    path([
      { x: startX, y: 0 },
      { x: startX, y: buffer.height },
    ]);
    ctx.setLineDash([]);
  }
  if (!trail.length) {
    ctx.strokeStyle = "#72cfff";
    path(scale);
    scale.forEach(dot);
    if (template) dot(template);
  } else {
    ctx.strokeStyle = "#c0fc54";
    path(trail);
    dot(trail.at(-1));
  }
}
new ResizeObserver(render).observe(canvas);
function stop(message = "Tracking stopped. Reset to calibrate a new set.") {
  const old = run;
  run = null;
  old?.ws?.close();
  old?.vision?.close();
  cancelAnimationFrame(old?.raf);
  if (video.srcObject) video.pause();
  $("status").textContent = video.srcObject ? "Paused" : "Camera off";
  $("action").disabled = !!video.srcObject;
  $("stopFull").hidden = true;
  $("reset").disabled = !video.srcObject;
  $("save").disabled = !rows.length;
  $("action").textContent = video.srcObject ? "Tracking stopped" : "Start camera";
  cue(message);
  metrics();
}
function close() {
  stop("Position the camera side-on.");
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  $("off").hidden = true;
  $("diagram").hidden = false;
  $("status").textContent = "Camera off";
  $("reset").disabled = true;
  $("length").disabled = $("mode").disabled = $("action").disabled = false;
  $("action").textContent = "Start camera";
  $("scale").textContent = "Awaiting calibration";
  scale = [];
  template = null;
  trail = [];
  startX = null;
  render();
}
function reset() {
  stop();
  scale = [];
  template = null;
  trail = [];
  startX = null;
  ppm = null;
  $("length").disabled = $("mode").disabled = false;
  $("scale").textContent = "Awaiting calibration";
  $("action").textContent = "Start tracking";
  $("action").disabled = true;
  $("status").textContent = "Calibrating";
  cue("Tap one end of the reference.");
  render();
}
$("mode").onchange = () => {
  $("how").textContent = marker()
    ? "Select both ends of the reference, then a high-contrast mark on the bar."
    : "Keep both wrists in view. Their midpoint estimates the bar position. Both wrists must be visible.";
  if (video.srcObject) reset();
};
$("length").oninput = () => {
  $("distance").textContent = $("length").value + " cm";
};
function frame() {
  b.drawImage(video, 0, 0, buffer.width, buffer.height);
  return b.getImageData(0, 0, buffer.width, buffer.height).data;
}
canvas.onpointerdown = (e) => {
  if (!video.srcObject || run || !$("action").disabled || (ppm && (!marker() || template))) return;
  const rect = canvas.getBoundingClientRect(),
    k = Math.min(rect.width / buffer.width, rect.height / buffer.height);
  const point = {
    x: (e.clientX - rect.left - rect.width / 2) / k + buffer.width / 2,
    y: (e.clientY - rect.top - rect.height / 2) / k + buffer.height / 2,
  };
  if (point.x < 0 || point.x >= buffer.width || point.y < 0 || point.y >= buffer.height) return;
  if (scale.length < 2) {
    if (!$("length").value || !$("length").checkValidity()) {
      cue("Enter a reference length from 1 to 500 cm.");
      return;
    }
    if (!scale.length) {
      scale.push(point);
      $("length").disabled = true;
      cue("Tap the other end.");
      render();
      return;
    }
    const span = Math.hypot(point.x - scale[0].x, point.y - scale[0].y);
    if (span < 25) {
      cue("Choose a longer reference in the frame.");
      return;
    }
    scale.push(point);
    ppm = (span * 100) / Number($("length").value);
    $("scale").textContent = Math.round(ppm) + " tracking px/m";
    if (marker()) {
      cue("Tap the mark on your bar.");
      render();
      return;
    }
  } else
    try {
      template = new Marker(frame(), buffer.width, buffer.height, point.x, point.y);
    } catch (err) {
      cue(err.message);
      return;
    }
  $("action").disabled = false;
  cue("Ready. Start tracking with the bar in place.");
  render();
};
async function loop(r) {
  if (run !== r) return;
  const t = Math.round(video.currentTime * 1000);
  if (t > r.prev && video.readyState >= 2) {
    let point;
    try {
      if (marker()) point = template.next(frame());
      else {
        const { points } = await r.vision.run(video, t);
        if (run !== r) return;
        if (visible(points[15]) && visible(points[16]))
          point = {
            x: ((points[15].x + points[16].x) * buffer.width) / 2,
            y: ((points[15].y + points[16].y) * buffer.height) / 2,
          };
      }
      if (!point) {
        stop("Tracking lost. Reset and choose a clearer view.");
        return;
      }
      if (r.prev >= 0 && t - r.prev > 500) {
        stop("Video stalled. Reset to resume.");
        return;
      }
      r.prev = t;
      const alpha = marker() ? 0.7 : 0.42;
      const smooth = r.last
        ? { x: alpha * point.x + (1 - alpha) * r.last.x, y: alpha * point.y + (1 - alpha) * r.last.y }
        : point;
      r.last = smooth;
      r.startY ??= smooth.y;
      startX ??= smooth.x;
      trail.push(smooth);
      if (trail.length > 240) trail.shift();
      drift = Math.max(drift, Math.abs(smooth.x - startX) / ppm);
      render();
      if (r.ws.bufferedAmount > 32768 || r.pending.size > 90) throw Error();
      r.pending.set(t, smooth);
      r.ws.send(
        JSON.stringify({ sessionId: r.id, xPixel: smooth.x, yPixel: smooth.y, timestampMillis: t }),
      );
      if (t - r.start > 240000) {
        stop("Four-minute limit reached.");
        return;
      }
    } catch {
      if (run === r) stop("Tracking interrupted. Reset and retry.");
      return;
    }
  }
  r.raf = requestAnimationFrame(() => loop(r));
}
async function start() {
  const r = (run = { prev: -1, id: crypto.randomUUID(), pending: new Map() });
  $("mode").disabled = true;
  $("reset").disabled = true;
  $("action").textContent = "Stop tracking";
  $("stopFull").hidden = false;
  $("status").textContent = "Connecting";
  cue("Keep the bar still.");
  try {
    if (!marker()) {
      r.vision = new Vision();
      await r.vision.init();
      if (run !== r) return;
    }
    const url = new URL("/ws/vbt", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = (r.ws = new WebSocket(url));
    ws.onopen = async () => {
      if (run !== r) return;
      ws.send(JSON.stringify({ referencePixelLength: ppm, referenceRealWorldMeters: 1 }));
      try {
        await video.play();
      } catch {
        if (run === r) stop("Could not resume camera.");
        return;
      }
      if (run !== r) return;
      rows = [];
      peaks = [];
      velocity = drift = 0;
      $("save").disabled = true;
      r.start = video.currentTime * 1000;
      $("status").textContent = "Tracking";
      cue("Following " + (marker() ? "marker" : "wrists"));
      loop(r);
    };
    ws.onmessage = (event) => {
      if (run !== r) return;
      const m = JSON.parse(event.data);
      if (m.error) {
        stop("Signal interrupted. Reset to continue.");
        return;
      }
      if (m.type === "velocity") {
        const p = r.pending.get(m.timestampMillis);
        if (!p) return;
        r.pending.delete(m.timestampMillis);
        velocity = m.velocityMetersPerSecond;
        rows.push([m.timestampMillis, (p.x - startX) / ppm, (r.startY - p.y) / ppm, velocity, m.phase]);
        cue(m.phase.toLowerCase() + " · " + velocity.toFixed(2) + " m/s");
      } else if (m.type === "repSummary") peaks.push(m.peakConcentricVelocityMps);
      metrics();
    };
    ws.onclose = () => {
      if (run === r) stop("Connection lost. Reset and retry.");
    };
  } catch {
    if (run === r) stop("Could not start tracking. Reset and retry.");
  }
}
$("action").onclick = async () => {
  if (run) {
    stop();
    return;
  }
  if (video.srcObject) {
    start();
    return;
  }
  if (opening) return;
  opening = true;
  $("action").disabled = true;
  cue("Opening camera…");
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: $("facing").value }, width: { ideal: 960 } },
      audio: false,
    });
    video.srcObject.getVideoTracks()[0].onended = close;
    await video.play();
    buffer.width = Math.round((560 * video.videoWidth) / Math.max(video.videoWidth, video.videoHeight));
    buffer.height = Math.round(
      (560 * video.videoHeight) / Math.max(video.videoWidth, video.videoHeight),
    );
    $("off").hidden = false;
    $("diagram").hidden = true;
    reset();
    await video.play();
  } catch {
    close();
    cue("Camera unavailable. Check browser permissions.");
  } finally {
    opening = false;
  }
};
$("reset").onclick = () => {
  reset();
  video.play().catch(close);
};
$("off").onclick = close;
$("stopFull").onclick = () => stop();
$("expand").onclick = () => expand($("stage"));
$("save").onclick = () =>
  download("bar-path-" + Date.now(), [
    ["timestamp_ms", "horizontal_m", "vertical_m", "speed_mps", "phase"],
    ...rows,
  ]);
window.addEventListener("pagehide", close);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && video.srcObject) close();
});
metrics();
