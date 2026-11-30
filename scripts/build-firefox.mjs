import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { stageExtension } from "./lib/build-config.mjs";
import { zipDirectory } from "./lib/zip.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "extension");
const dist = path.join(root, "dist");
const manifest = JSON.parse(await readFile(path.join(root, "manifests/firefox.json"), "utf8"));
const sharedManifest = JSON.parse(await readFile(path.join(source, "manifest.json"), "utf8"));
manifest.version = sharedManifest.version;
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version)) throw new Error("Versi manifest tidak valid.");
await mkdir(dist, { recursive: true });
const stage = await mkdtemp(path.join(dist, ".firefox-build-"));
try {
  const unpacked = path.join(stage, "firefox");
  await stageExtension(unpacked);
  await writeFile(path.join(unpacked, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  const basename = `catatan-ujianku-firefox-${manifest.version}-unsigned`;
  const zip = path.join(stage, basename + ".zip");
  await writeFile(zip, await zipDirectory(unpacked));
  // .xpi adalah arsip ZIP WebExtension. Ini BUKAN tanda tangan Mozilla.
  await cp(zip, path.join(stage, basename + ".xpi"));
  await rm(path.join(dist, "firefox"), { recursive: true, force: true });
  await rename(unpacked, path.join(dist, "firefox"));
  for (const ext of [".zip", ".xpi"]) {
    await rename(path.join(stage, basename + ext), path.join(dist, basename + ext));
  }
  console.log(`Source siap dimuat: ${path.join(dist, "firefox/manifest.json")}`);
  console.log(`Paket: ${path.join(dist, basename + ".xpi")}`);
  console.log("Paket belum ditandatangani Mozilla. Gunakan about:debugging untuk instalasi sementara.");
} finally {
  await rm(stage, { recursive: true, force: true });
}
