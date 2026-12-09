import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stageExtension } from "./lib/build-config.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const work = path.join(root, ".build");
await mkdir(work, { recursive: true });
const temporary = await mkdtemp(path.join(work, "drive-scope-test-"));
const stage = path.join(temporary, "chrome");
const destination = path.join(root, "dist/chrome");
const experiment = path.join(root, "experiments/drive-scope-probe");
try {
  const environment = { ...process.env };
  // Optional separate test project, without rewriting the user's normal .env.
  if (process.env.GOOGLE_SCOPE_TEST_CLIENT_ID) environment.GOOGLE_CHROME_CLIENT_ID = process.env.GOOGLE_SCOPE_TEST_CLIENT_ID;
  await stageExtension(stage, { environment });
  for (const [from, to] of Object.entries({
    "core.js": "scope-probe-core.js", "page.js": "scope-probe-page.js", "page.html": "scope-probe.html",
    "page.css": "scope-probe.css", "launch.js": "scope-probe-launch.js", "launch.html": "scope-probe-launch.html"
  })) await cp(path.join(experiment, from), path.join(stage, to));
  const manifest = JSON.parse(await readFile(path.join(stage, "manifest.json"), "utf8"));
  manifest.name = "Catatan Ujianku (Drive scope test)";
  manifest.version_name = `${manifest.version} · drive.file + drive.appfolder test`;
  manifest.action.default_popup = "scope-probe-launch.html";
  await writeFile(path.join(stage, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  await writeFile(path.join(stage, "scope-probe-build.json"), JSON.stringify({ experiment: true, created_at: new Date().toISOString(),
    main_version: manifest.version, source_default_unchanged: true, cloud_configuration_changed: false,
    separate_test_client_override: Boolean(process.env.GOOGLE_SCOPE_TEST_CLIENT_ID) }, null, 2) + "\n");
  await mkdir(path.dirname(destination), { recursive: true });
  let backup = null;
  try { backup = path.join(temporary, "previous-chrome"); await rename(destination, backup); }
  catch (error) { if (error.code !== "ENOENT") throw error; backup = null; }
  try { await rename(stage, destination); }
  catch (error) { if (backup) await rename(backup, destination); throw error; }
  console.log(`Build diagnostik: ${destination}`);
  console.log("Path Chrome tetap sama agar callback instalasi yang ada dapat dipakai. Reload manual hanya setelah tidak ada ujian aktif.");
  console.log("Klik ikon extension → Open test / Buka pengujian. Login meminta drive.file + drive.appfolder tanpa Picker.");
  console.log("Source utama, ZIP rilis, .env, dan konfigurasi Google Cloud tidak diubah. Jangan unggah build diagnostik ini ke Store.");
  console.log("Pulihkan popup normal: npm run build:chrome, lalu Reload manual.");
} finally { await rm(temporary, { recursive: true, force: true }); }
