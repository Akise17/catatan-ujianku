import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildConfig } from "./lib/build-config.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = path.join(root, "dist");
const manifest = JSON.parse(await readFile(path.join(root, "extension/manifest.json"), "utf8"));
const version = manifest.version;
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const firefox = JSON.parse(await readFile(path.join(root, "manifests/firefox.json"), "utf8"));
if (pkg.version !== version || firefox.version !== version) throw Error("Samakan versi package dan kedua manifest sebelum rilis.");
// Store installations use their own runtime identity, never a development
// installation's redirect override. Do not modify the developer's .env file.
const environment = { ...process.env, GOOGLE_CHROME_REDIRECT_URI: "", GOOGLE_FIREFOX_REDIRECT_URI: "" };
const config = await buildConfig(root, environment);
for (const family of ["chrome", "firefox"]) {
  if (!config.drive[family].clientId) throw Error(`Client ID publik ${family} belum diisi di .env.`);
}
for (const script of ["build-chrome-zip.mjs", "build-firefox.mjs", "build-firefox-review-source.mjs"]) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script)], { cwd: root, env: environment, stdio: "inherit" });
  if (result.status !== 0) throw Error(`Build rilis gagal: ${script}`);
}
for (const family of ["chrome", "firefox"]) {
  const directory = path.join(dist, family);
  const built = JSON.parse(await readFile(path.join(directory, "manifest.json"), "utf8"));
  if (built.version !== version || built.version_name || built.options_ui || built.options_page || built.action?.default_popup !== "popup.html") throw Error("Manifest produksi tidak sesuai.");
  const { CONFIG } = await import(pathToFileURL(path.join(directory, "config.js")).href);
  if (CONFIG.drive.scopeTest || CONFIG.drive[family].redirectUri || !CONFIG.drive[family].clientId) throw Error("Konfigurasi produksi tidak sesuai.");
  const inspect = async dir => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (/^\.env(?:\.|$)|\.pem$|^scope-probe-build\.json$|^experiments$|^node_modules$|^\.git$/i.test(entry.name)) throw Error(`File pengembangan masuk paket: ${entry.name}`);
      if (entry.isDirectory()) await inspect(path.join(dir, entry.name));
    }
  };
  await inspect(directory);
}
const files = [
  `catatan-ujianku-chrome-${version}.zip`,
  `catatan-ujianku-firefox-${version}-unsigned.xpi`,
  `catatan-ujianku-firefox-${version}-unsigned.zip`,
  `catatan-ujianku-firefox-${version}-reviewer-source.zip`
];
const hashes = await Promise.all(files.map(async name => `${createHash("sha256").update(await readFile(path.join(dist, name))).digest("hex")}  ${name}`));
await mkdir(dist, { recursive: true });
await writeFile(path.join(dist, `SHA256SUMS-${version}.txt`), hashes.join("\n") + "\n");
await writeFile(path.join(dist, `PUBLISH-${version}.md`), `# Catatan Ujianku ${version}

Paket produksi, tanpa halaman uji atau pemilih folder. Drive opsional memakai drive.file + drive.appfolder (Google dapat mengembalikan alias drive.appdata). Koneksi melalui link folder memverifikasi dummy bila metadata tidak tersedia, lalu memindahkannya ke Sampah sebelum ujian dimulai. Kegagalan pembersihan disimpan untuk dicoba ulang.

- Chrome Web Store: unggah ${files[0]} sebagai versi baru pada listing ichapodaekaabhehfbiddldjnikiddbk.
- Mozilla Add-ons: unggah ${files[1]} sebagai versi baru pada listing Catatan Ujianku; lampirkan ${files[3]} bila diminta source. XPI ini belum ditandatangani Mozilla.
- Redirect produksi dihitung dari identity API browser. Override redirect pengembangan di .env tidak dimasukkan ke paket rilis. Daftarkan callback instalasi Store pada OAuth Web client yang sesuai.
- Cocokkan deklarasi Google Data Access dan Store dengan scope serta kebijakan privasi versi ini. Build tidak mengubah Google Cloud dan tidak menyatakan izin sudah disetujui Google.
- Catatan rilis: koneksi dari link tanpa pemilih folder; dummy diverifikasi dan dibersihkan sebelum Mulai ujian; retry pembersihan tersimpan; log lokal, rekaman opsional, countdown, bahasa EN/ID, dan antrean upload dipertahankan.

Periksa SHA256SUMS-${version}.txt. Hasil pengujian dan batas verifikasi ada di TESTING.md dalam repository. Paket belum diunggah atau diterbitkan oleh perintah build ini.
`);
console.log(`Paket produksi ${version} siap. Petunjuk: ${path.join(dist, `PUBLISH-${version}.md`)}`);
