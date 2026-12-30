// A dedicated parent lets Cancel stop even a stalled createWorker(), before
// Tesseract exposes a handle to its recognition worker.
self.onmessage = async ({ data: image }) => {
  let worker;
  function failed() {
    self.postMessage({ state: "failed" });
  }
  try {
    self.importScripts("tesseract.min.js");
    const { createWorker, OEM, PSM } = self.Tesseract;
    const base = new URL(".", self.location.href).href;
    worker = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: base + "worker.min.js",
      workerBlobURL: false,
      corePath: base,
      langPath: base,
      cacheMethod: "none",
      errorHandler: failed,
    });
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    self.postMessage({ state: "reading" });
    const { data } = await worker.recognize(image);
    self.postMessage({
      state: "done",
      text: data.text,
      confidence: data.confidence,
    });
  } catch {
    failed();
  } finally {
    await worker?.terminate();
  }
};
