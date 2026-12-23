import { visible, measure, clamp, exercises, bySide } from "./motion.js";
export function draw(canvas, frame, options = {}) {
  const { ghost, cover, flip, photo, key = "squat", clear = true, labels = true } = options;
  const ctx = canvas.getContext("2d"),
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  if (clear) ctx.clearRect(0, 0, w, h);
  if (!frame) return;
  const { points: p, s, ratio } = frame;
  const H = (cover ? Math.max : Math.min)(w / ratio, h),
    W = H * ratio;
  const at = (i) => ({
    x: (w - W) / 2 + W * (flip ? 1 - p[i].x : p[i].x),
    y: (h - H) / 2 + H * p[i].y,
  });
  const line = (a, b) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  const dot = (a, r) => {
    ctx.beginPath();
    ctx.arc(a.x, a.y, r, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  };
  const k = clamp(w / 720, 0.68, 1.2),
    color = ghost ? "#72cfff" : "#c0fc54";
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = color;
  if (ghost) {
    ctx.globalAlpha = 0.7;
    ctx.setLineDash([5, 5]);
  }
  ctx.shadowColor = "#0009";
  ctx.shadowBlur = 4;
  const path = [15, 13, 11, 23, 25, 27, 31].map((i) => i + s);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (!visible(p[a]) || !visible(p[b])) continue;
    ctx.lineWidth = (ghost ? 2 : 3) * k;
    line(at(a), at(b));
  }
  ctx.setLineDash([]);
  for (const i of path)
    if (visible(p[i])) {
      ctx.fillStyle = ghost ? color : "#161b10";
      ctx.lineWidth = 2.6 * k;
      dot(at(i), 5 * k);
      if (!ghost) {
        ctx.fillStyle = "#fff";
        ctx.lineWidth = 0.1;
        dot(at(i), 2.1 * k);
      }
    }
  if (!ghost && labels) {
    const label = (ids, title, side) => {
      const group = bySide(ids, s);
      if (group.some((i) => !visible(p[i]))) return;
      const [a, b, c] = group.map(at),
        deg = frame.value ?? Math.round(measure(p, group, ratio));
      if (!Number.isFinite(deg)) return;
      const start = Math.atan2(a.y - b.y, a.x - b.x),
        end = Math.atan2(c.y - b.y, c.x - b.x);
      const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.arc(b.x, b.y, 38 * k, start, start + delta, delta < 0);
      ctx.closePath();
      ctx.fillStyle = "#bcff4a33";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const small = w < 480,
        txt = (small ? "" : title + "  ") + deg + "°";
      ctx.font = "600 " + (small ? 12 : 14) + "px Inter,Arial";
      const box = ctx.measureText(txt).width + 22,
        bh = small ? 26 : 33;
      let x = b.x + side * (photo ? 80 * k : 48 * k) - (side < 0 ? box : 0);
      if (x < 6 || x + box > w - 6) x = b.x - side * 36 * k - (side > 0 ? box : 0);
      x = clamp(x, 6, w - box - 6);
      const y = clamp(b.y - (photo ? 46 : 30) * k, 38, h - bh - 32);
      ctx.strokeStyle = "#fff9";
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      line(b, { x: x + box / 2, y: y + bh / 2 });
      ctx.setLineDash([]);
      ctx.fillStyle = "#101314eb";
      ctx.strokeStyle = "#ffffff45";
      ctx.beginPath();
      ctx.roundRect(x, y, box, bh, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, x + 11, y + bh / 2);
      ctx.strokeStyle = color;
    };
    if (photo) label([11, 23, 25], "Hip", -1);
    label(exercises[key][2], exercises[key][1], 1);
  }
  ctx.restore();
}
