import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { stageExtension } from "./lib/build-config.mjs";
import { zipDirectory } from "./lib/zip.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "extension");
const manifest = JSON.parse(await readFile(path.join(source, "manifest.json"), "utf8"));
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version)) throw new Error("Versi manifest tidak valid.");
const dist = path.join(root, "dist");
await mkdir(dist, { recursive: true });
const stage = await mkdtemp(path.join(dist, ".chrome-build-"));
try {
  const unpacked = path.join(stage, "extension");
  await stageExtension(unpacked);
  const basename = `catatan-ujianku-chrome-${manifest.version}.zip`;
  await writeFile(path.join(stage, basename), await zipDirectory(unpacked));
  await rename(path.join(stage, basename), path.join(dist, basename));
  await rm(path.join(dist, "chrome"), { recursive: true, force: true });
  await rename(unpacked, path.join(dist, "chrome"));
  console.log(`Load unpacked: ${path.join(dist, "chrome")}`);
  console.log(`ZIP Chrome: ${path.join(dist, basename)}`);
  console.log("Ekstrak, lalu pilih folder yang berisi manifest.json melalui Load unpacked.");
} finally {
  await rm(stage, { recursive: true, force: true });
}
