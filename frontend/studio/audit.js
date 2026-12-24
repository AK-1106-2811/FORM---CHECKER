import { angle } from "./motion.js";
import { $ } from "./ui.js";

const landmarks = {
  Knee: ["hip", "knee", "ankle"],
  Hip: ["shoulder", "hip", "knee"],
  Elbow: ["shoulder", "elbow", "wrist"],
};
// The original clip is object-fit: contain. Ignore the empty bars around it.
export function picture(w, h, ratio) {
  const height = Math.min(h, w / ratio),
    width = height * ratio;
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}
export function referenceAngle(points, ratio) {
  if (points.length !== 3 || !(ratio > 0)) return null;
  const value = angle(...points.map(({ x, y }) => ({ x: x * ratio, y })));
  return Number.isFinite(value) ? Math.round(value) : null;
}
export function createAudit(joint, canvas, pause, render, onChange) {
  let active = false,
    points = [],
    frame,
    rep;
  const toggle = $("markAngle"),
    undo = $("undoPoint"),
    output = $("auditOutput");
  const video = $("original");
  function label() {
    if (!rep) return;
    const entry = rep.audit;
    if (active && points.length < 3)
      output.textContent =
        "Tap the " +
        (frame.s ? "right" : "left") +
        " " +
        landmarks[joint][points.length] +
        " center · " +
        (points.length + 1) +
        " of 3";
    else if (entry)
      output.textContent =
        "At " +
        entry.seconds.toFixed(2) +
        "s · Manual " +
        entry.manual +
        "° · Tracked " +
        entry.tracked +
        "° · Difference " +
        Math.abs(entry.manual - entry.tracked) +
        "°";
    else
      output.textContent =
        "Mark three joints on a paused frame to compare angles. Rep scores stay unchanged.";
    undo.hidden = !active || !points.length;
  }
  function close() {
    active = false;
    points = [];
    toggle.textContent = "Check angle";
    toggle.setAttribute("aria-pressed", "false");
    canvas.classList.remove("marking");
    label();
  }
  function draw(f, r) {
    if (active && (frame !== f || r !== rep)) close();
    frame = f;
    rep = r;
    label();
    if (!active) return false;
    const ctx = canvas.getContext("2d");
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return true;
    const { width, height, left, top } = picture(w, h, f.ratio);
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(scale * w);
    canvas.height = Math.round(scale * h);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.strokeStyle = "#72cfff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const dots = points.map((p) => [left + p.x * width, top + p.y * height]);
    for (const [x, y] of dots) ctx.lineTo(x, y);
    ctx.stroke();
    for (const [x, y] of dots) {
      ctx.fillStyle = "#0c0e10";
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    return true;
  }
  toggle.onclick = () => {
    pause();
    if (active) {
      close();
      render();
      return;
    }
    if (!frame) return;
    $("footage").checked = true;
    video.hidden = false;
    active = true;
    canvas.classList.add("marking");
    toggle.textContent = "Done";
    toggle.setAttribute("aria-pressed", "true");
    render();
  };
  undo.onclick = () => {
    points.pop();
    render();
  };
  canvas.onclick = (e) => {
    if (!active || points.length === 3 || video.seeking || video.readyState < 2) return;
    const box = canvas.getBoundingClientRect(),
      rect = picture(box.width, box.height, frame.ratio);
    const x = (e.clientX - box.left - rect.left) / rect.width,
      y = (e.clientY - box.top - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    const prev = points.at(-1);
    if (prev && Math.hypot((x - prev.x) * rect.width, (y - prev.y) * rect.height) < 5) return;
    points.push({ x, y });
    if (points.length === 3) {
      const manual = referenceAngle(points, frame.ratio);
      if (manual === null) {
        points.pop();
        return;
      }
      rep.audit = { seconds: frame.t / 1000, manual, tracked: frame.value };
      onChange?.();
    }
    draw(frame, rep);
  };
  return { draw, close };
}
