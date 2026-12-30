import { copyFile, mkdir, readdir } from "node:fs/promises";
import pkg from "../package.json" with { type: "json" };

const version = pkg.dependencies["tesseract.js"];
const out = `public/ocr/${version}`;
await mkdir(out, { recursive: true });

async function copy(source, name = source.split("/").at(-1)) {
  await copyFile("node_modules/" + source, out + "/" + name);
}

for (const file of ["tesseract.min.js", "worker.min.js"]) {
  await copy("tesseract.js/dist/" + file);
  await copy("tesseract.js/dist/" + file + ".LICENSE.txt");
}
// The loader selects the appropriate embedded WASM build on the device.
for (const file of await readdir("node_modules/tesseract.js-core")) {
  if (file.endsWith(".wasm.js")) await copy("tesseract.js-core/" + file);
}
await copy("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz");
await copy("@tesseract.js-data/eng/package.json", "eng.package.json");
await copy("tesseract.js/LICENSE.md", "tesseract.LICENSE.md");
await copy("tesseract.js-core/LICENSE", "core.LICENSE.txt");
await copyFile("scripts/invoice-worker.js", out + "/invoice-worker.js");
