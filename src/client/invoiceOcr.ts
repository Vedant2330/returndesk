"use client";

const assetRoot = "/ocr/7.0.0";
const unreadable = "Couldn’t decode this image. Choose a complete PNG or JPEG.";
const unavailable =
  "Couldn’t read the invoice. Retry or enter the details manually.";

type Source = File | "sample";
type Result = { state: "done"; text: string; confidence: number };
type Message = Result | { state: "reading" } | { state: "failed" };

class ImageError extends Error {}

// Check the encoded dimensions before asking the browser to allocate pixels.
function dimensions(data: DataView, type: string) {
  if (data.byteLength < 24) throw new ImageError(unreadable);
  if (
    data.getUint32(0) === 0x89504e47 &&
    data.getUint32(4) === 0x0d0a1a0a &&
    (!type || type === "image/png")
  ) {
    if (
      data.getUint32(12) !== 0x49484452 ||
      data.getUint32(data.byteLength - 8) !== 0x49454e44
    )
      throw new ImageError(unreadable);
    return [data.getUint32(16), data.getUint32(20)];
  }
  if (data.getUint16(0) !== 0xffd8 || (type && type !== "image/jpeg"))
    throw new ImageError("Choose a PNG or JPEG image. Check the file format.");
  // JPEG metadata segments can precede the start-of-frame marker.
  for (let i = 2; i + 9 < data.byteLength && data.getUint8(i) === 0xff;) {
    if (data.getUint8(i + 1) === 0xff) {
      i++;
      continue;
    }
    const marker = data.getUint8(i + 1);
    const length = data.getUint16(i + 2);
    if (length < 2 || i + 2 + length > data.byteLength || marker === 0xda)
      break;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (data.getUint16(data.byteLength - 2) !== 0xffd9) break;
      return [data.getUint16(i + 7), data.getUint16(i + 5)];
    }
    i += 2 + length;
  }
  throw new ImageError(unreadable);
}

async function validate(image: Blob) {
  if (image.size > 5 * 1024 * 1024)
    throw new ImageError("Choose an image up to 5 MiB.");
  const [width, height] = dimensions(
    new DataView(await image.arrayBuffer()),
    image.type,
  );
  if (!width || !height) throw new ImageError(unreadable);
  if (width * height > 12_000_000)
    throw new ImageError("Choose an image up to 12 megapixels.");
  const bitmap = await createImageBitmap(image).catch(() => {
    throw new ImageError(unreadable);
  });
  try {
    if (bitmap.width * bitmap.height !== width * height)
      throw new ImageError(unreadable);
  } finally {
    bitmap.close();
  }
}

type Events = {
  preview: (url: string) => void;
  reading: () => void;
  complete: (result: Result) => void;
  failed: (message: string) => void;
};

// Each scan owns its fetch, preview and worker, including during startup.
// The preview remains available for review until the caller disposes the scan.
export function scanInvoice(source: Source, events: Events) {
  const controller = new AbortController();
  const { signal } = controller;
  let worker: Worker | undefined;
  let preview: string | undefined;
  const timer = setTimeout(
    () => fail("Scanning timed out. Retry or enter the details manually."),
    45000,
  );

  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  }
  function dispose() {
    controller.abort();
    stop();
    if (preview) URL.revokeObjectURL(preview);
    preview = undefined;
  }
  function fail(message: string) {
    if (signal.aborted) return;
    dispose();
    events.failed(message);
  }
  async function start() {
    let image: Blob;
    if (source === "sample") {
      const response = await fetch("/sample-invoice.png", { signal });
      if (!response.ok) throw Error();
      image = await response.blob();
    } else image = source;
    await validate(image);
    if (signal.aborted) return;
    preview = URL.createObjectURL(image);
    events.preview(preview);
    worker = new Worker(assetRoot + "/invoice-worker.js");
    worker.onerror = worker.onmessageerror = () => fail(unavailable);
    worker.onmessage = ({ data }: MessageEvent<Message>) => {
      if (signal.aborted || !worker) return;
      if (data.state === "reading") return events.reading();
      if (data.state === "failed") return fail(unavailable);
      if (!data.text.trim())
        return fail(
          "No text found. Try a clearer image or enter details manually.",
        );
      stop();
      events.complete(data);
    };
    worker.postMessage(image);
  }
  start().catch((error) =>
    fail(error instanceof ImageError ? error.message : unavailable),
  );
  return dispose;
}
