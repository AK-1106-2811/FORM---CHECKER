// Sparse zero-mean normalized cross-correlation. The original patch stays fixed,
// preventing drift into the background when the bar is briefly occluded.
export class Marker {
  constructor(frame, w, h, x, y) {
    this.w = w;
    this.h = h;
    this.x = Math.round(x);
    this.y = Math.round(y);
    if (!this.inside(this.x, this.y)) throw Error("Choose a point farther from the edge.");
    this.offsets = [];
    this.ref = [];
    for (let row = -10; row <= 10; row += 2)
      for (let col = -10; col <= 10; col += 2) {
        const offset = 4 * (row * w + col) + 1;
        this.offsets.push(offset);
        this.ref.push(frame[4 * (this.y * w + this.x) + offset]);
      }
    const avg = this.ref.reduce((a, b) => a + b) / this.ref.length;
    const norm = Math.sqrt(this.ref.reduce((s, x) => s + (x - avg) ** 2, 0));
    if (norm / Math.sqrt(this.ref.length) < 10)
      throw Error("Choose a higher contrast mark, such as tape on the bar.");
    this.ref = this.ref.map((x) => (x - avg) / norm);
  }
  inside(x, y) {
    return x >= 10 && y >= 10 && x < this.w - 10 && y < this.h - 10;
  }
  score(data, x, y) {
    if (!this.inside(x, y)) return -1;
    const start = 4 * (y * this.w + x);
    let dot = 0,
      sum = 0,
      sq = 0;
    for (let i = 0; i < this.ref.length; i++) {
      const n = data[start + this.offsets[i]];
      dot += n * this.ref[i];
      sum += n;
      sq += n * n;
    }
    return dot / Math.sqrt(Math.max(1, sq - (sum * sum) / this.ref.length));
  }
  next(data) {
    let best = { x: this.x, y: this.y, quality: -1 };
    const scan = (cx, cy, r, step) => {
      for (let y = cy - r; y <= cy + r; y += step)
        for (let x = cx - r; x <= cx + r; x += step) {
          const q = this.score(data, x, y) - 0.0015 * Math.hypot(x - this.x, y - this.y);
          if (q > best.quality) best = { x, y, quality: q };
        }
    };
    scan(this.x, this.y, 30, 2);
    scan(best.x, best.y, 2, 1);
    if (best.quality < 0.66) return null;
    this.x = best.x;
    this.y = best.y;
    return best;
  }
}
