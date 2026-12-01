import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { zipDirectory } from "./lib/zip.mjs";

// Package only original source and public OAuth identifiers already in the XPI.
// Never copy .env, private keys, browser profiles, recordings, or exam logs.
const root = fileURLToPath(new URL("../", import.meta.url));
const dist = path.join(root, "dist");
const target = path.join(dist, "firefox");
const { CONFIG } = await import(pathToFileURL(path.join(target, "config.js")).href);
const manifest = JSON.parse(await readFile(path.join(target, "manifest.json"), "utf8"));
await mkdir(path.join(root, ".build"), { recursive: true });
const temp = await mkdtemp(path.join(root, ".build/firefox-review-source-"));
const source = path.join(temp, "source");
await mkdir(source);
const clean = from => !/^\.env(?:\.|$)/i.test(path.basename(from)) && !/\.pem$/i.test(from) && path.basename(from) !== ".DS_Store";
try {
  for (const name of ["extension", "manifests", "package.json", "LICENSE", "scripts/build-firefox.mjs", "scripts/lib"]) {
    const dest = path.join(source, name);
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(path.join(root, name), dest, { recursive: true, filter: clean });
  }
  const oauth = {};
  for (const family of ["chrome", "firefox"]) {
    oauth[family] = { clientId: CONFIG.drive[family].clientId, redirectUri: CONFIG.drive[family].redirectUri };
  }
  await writeFile(path.join(source, "reviewer-public-oauth.json"), JSON.stringify(oauth, null, 2) + "\n");
  await writeFile(path.join(source, "reviewer-build.mjs"), `import { readFile } from "node:fs/promises";
const oauth = JSON.parse(await readFile(new URL("reviewer-public-oauth.json", import.meta.url), "utf8"));
process.env.GOOGLE_CLIENT_ID = "";
for (const family of ["chrome", "firefox"]) {
  process.env["GOOGLE_" + family.toUpperCase() + "_CLIENT_ID"] = oauth[family].clientId;
  process.env["GOOGLE_" + family.toUpperCase() + "_REDIRECT_URI"] = oauth[family].redirectUri;
}
await import("./scripts/build-firefox.mjs");
`);
  await writeFile(path.join(source, "BUILD-FOR-REVIEW.md"), `# Catatan Ujianku ${manifest.version} — reviewer source

This archive contains original, readable JavaScript/HTML/CSS and a reproducible build. No external runtime dependencies, minification, bundling, transpilation or template engines. The build copies source files, substitutes the Firefox manifest and serializes public OAuth configuration into config.js.

Environment: Windows, macOS or Linux, Node.js 20 or later (verified with Node.js 22.22.2). Install Node.js from https://nodejs.org/en/download if necessary. No npm install, network access, credentials, shell-specific tools or companion software is required to build.

1. Extract this source archive.
2. In the extracted directory run: node reviewer-build.mjs
3. The output is dist/firefox/ and dist/catatan-ujianku-firefox-${manifest.version}-unsigned.xpi (also .zip).
4. Compare executable files under dist/firefox/ with the submitted XPI. File bytes match; ZIP timestamps may differ.

reviewer-public-oauth.json contains ONLY public OAuth client identifiers and redirect URIs already distributed in the submitted XPI. It contains no client secret, token or private key. reviewer-build.mjs applies these values in memory so the private developer .env file is unnecessary. Do not supply your own credentials to reproduce the package.

Source repository: https://github.com/Akise17/catatan-ujianku
License: MIT. Optional Google login and screen capture are not needed to test local logging and JSON/CSV export. No real exam records are included.
`);
  const built = spawnSync(process.execPath, [path.join(source, "reviewer-build.mjs")], { cwd: source, encoding: "utf8" });
  if (built.status !== 0) throw new Error("Reviewer build failed: " + built.stderr);
  const files = async dir => {
    const all = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) all.push(...(await files(path.join(dir, entry.name))).map(f => entry.name + "/" + f));
      else all.push(entry.name);
    }
    return all.sort();
  };
  const expected = await files(target), actual = await files(path.join(source, "dist/firefox"));
  if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error("Reviewer build file list differs from submitted package.");
  for (const file of expected) {
    if (!(await readFile(path.join(target, file))).equals(await readFile(path.join(source, "dist/firefox", file)))) throw new Error("Reviewer build differs: " + file);
  }
  await rm(path.join(source, "dist"), { recursive: true });
  const output = path.join(dist, `catatan-ujianku-firefox-${manifest.version}-reviewer-source.zip`);
  await writeFile(output, await zipDirectory(source));
  console.log(`Reviewer source ready: ${output}`);
  console.log(`${expected.length} executable files reproduced byte for byte; no private .env or exam data included.`);
} finally {
  await rm(temp, { recursive: true, force: true });
}
