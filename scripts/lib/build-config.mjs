import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../../extension/config.js";

export const PROJECT_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const KEYS = ["GOOGLE_CLIENT_ID", "GOOGLE_CHROME_CLIENT_ID", "GOOGLE_FIREFOX_CLIENT_ID", "GOOGLE_CHROME_REDIRECT_URI", "GOOGLE_FIREFOX_REDIRECT_URI"];
const RESOURCES = ["manifest.json", "background.js", "config.js", "popup.html", "popup.css", "popup.js", "offscreen.html", "offscreen.js", "LICENSE", "lib", "icons", "_locales"];

// Nilai literal satu baris, tanpa interpolasi atau eksekusi perintah shell.
export function parseEnv(text) {
  const result = Object.create(null);
  for (const [index, raw] of text.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) throw new Error(`Format .env tidak valid pada baris ${index + 1}. Gunakan NAMA=nilai.`);
    let value = match[2];
    if (value.startsWith('"') || value.startsWith("'")) {
      const quote = value[0];
      const end = value.indexOf(quote, 1);
      if (end < 0 || !/^\s*(?:#.*)?$/.test(value.slice(end + 1))) throw new Error(`Tanda kutip .env tidak valid pada baris ${index + 1}.`);
      value = value.slice(1, end);
    } else value = value.split("#", 1)[0].trim();
    result[match[1]] = value;
  }
  return result;
}

export function applyOAuthEnv(base, values) {
  const result = structuredClone(base);
  const common = (values.GOOGLE_CLIENT_ID || "").trim();
  for (const family of ["chrome", "firefox"]) {
    const prefix = `GOOGLE_${family.toUpperCase()}`;
    const specific = (values[`${prefix}_CLIENT_ID`] || "").trim();
    const clientId = specific || common || base.drive[family].clientId.trim();
    const redirectUri = (values[`${prefix}_REDIRECT_URI`] ?? base.drive[family].redirectUri).trim();
    if (clientId && (clientId.length > 512 || !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))) throw new Error(`${prefix}_CLIENT_ID / GOOGLE_CLIENT_ID harus berupa OAuth Client ID yang berakhiran .apps.googleusercontent.com.`);
    if (redirectUri) {
      let url;
      try { url = new URL(redirectUri); } catch {}
      if (!url || url.username || url.password || url.hash || !(url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))) throw new Error(`${prefix}_REDIRECT_URI harus berupa URL HTTPS atau HTTP loopback yang terdaftar di Google.`);
    }
    result.drive[family] = { clientId, redirectUri };
  }
  return result;
}

export async function buildConfig(root = PROJECT_ROOT, environment = process.env) {
  let file = "";
  try { file = await readFile(path.join(root, ".env"), "utf8"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const parsed = parseEnv(file);
  const values = {};
  for (const key of KEYS) if (Object.hasOwn(environment, key) || Object.hasOwn(parsed, key)) values[key] = environment[key] ?? parsed[key];
  return applyOAuthEnv(CONFIG, values);
}

export async function stageExtension(destination, { root = PROJECT_ROOT, environment = process.env } = {}) {
  // Validasi sebelum membuat output. .env dan variabel selain allowlist tidak masuk paket.
  const config = await buildConfig(root, environment);
  await mkdir(destination, { recursive: true });
  const filter = from => {
    const name = path.basename(from).toLowerCase();
    return name !== ".ds_store" && name !== ".env" && !name.startsWith(".env.") && !name.endsWith(".pem");
  };
  for (const resource of RESOURCES) await cp(path.join(root, "extension", resource), path.join(destination, resource), { recursive: true, filter });
  await writeFile(path.join(destination, "config.js"), "// Dihasilkan saat build. OAuth Client ID bersifat publik; .env tidak disertakan.\nexport const CONFIG = Object.freeze(" + JSON.stringify(config, null, 2) + ");\n");
}
