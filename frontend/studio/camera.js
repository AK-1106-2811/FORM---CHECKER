// One inference in flight. Drop stale camera frames instead of queueing video.
export class Vision {
  async init(lite = false) {
    if (window.Worker && window.createImageBitmap && window.OffscreenCanvas) {
      try {
        this.worker = new Worker("/studio/worker.js");
        await this.send({ init: true, lite });
        return;
      } catch {
        this.worker?.terminate();
        this.worker = null;
      }
    }
    if (!this.closed) {
      this.engine = await import("./vision.js");
      this.model = await this.engine.loadModel(lite);
      if (this.closed) this.model.close();
    }
  }
  send(data) {
    return new Promise((resolve, reject) => {
      const id = setTimeout(() => reject(new Error("Pose model timed out")), 30000);
      this.abort = () => {
        clearTimeout(id);
        reject(new Error("Analysis cancelled"));
      };
      this.worker.onmessage = (e) => {
        clearTimeout(id);
        e.data.error ? reject(Error(e.data.error)) : resolve(e.data);
      };
      this.worker.onerror = () => {
        clearTimeout(id);
        reject(Error("Worker unavailable"));
      };
      this.worker.postMessage(data, data.frame ? [data.frame] : []);
    });
  }
  async run(video, t) {
    if (this.worker) {
      // Decoded video surfaces are not directly transferable on all browsers.
      // Canvas conversion also caps the amount of data sent to the worker.
      const w = video.videoWidth || video.naturalWidth,
        h = video.videoHeight || video.naturalHeight;
      const factor = Math.min(1, 960 / Math.max(w, h));
      if (!this.buffer || this.width !== w || this.height !== h) {
        this.width = w;
        this.height = h;
        this.buffer = new OffscreenCanvas(Math.round(w * factor), Math.round(h * factor));
      }
      this.buffer.getContext("2d").drawImage(video, 0, 0, this.buffer.width, this.buffer.height);
      const frame = this.buffer.transferToImageBitmap();
      if (this.closed) {
        frame.close();
        return;
      }
      return this.send({ frame, t });
    }
    return this.engine.infer(this.model, video, t);
  }
  close() {
    this.abort?.();
    this.closed = true;
    this.worker?.terminate();
    this.model?.close();
  }
}
