let engine, model;
self.onmessage = async ({ data }) => {
  try {
    if (data.init) {
      engine = await import("./vision.js");
      model = await engine.loadModel(data.lite);
      self.postMessage({ ready: true });
    } else self.postMessage(engine.infer(model, data.frame, data.t));
  } catch (error) {
    self.postMessage({ error: error.message });
  } finally {
    data.frame?.close();
  }
};
