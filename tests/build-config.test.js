import test from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CONFIG } from "../extension/config.js";
import { applyOAuthEnv, buildConfig, parseEnv, PROJECT_ROOT, stageExtension } from "../scripts/lib/build-config.mjs";

const shared = "123-shared.apps.googleusercontent.com";
const chrome = "123-chrome.apps.googleusercontent.com";
const firefox = "123-firefox.apps.googleusercontent.com";
async function temporary(task) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uts-env-"));
  try { await task(root); } finally { await rm(root, { recursive: true, force: true }); }
}

test(".env memakai nilai literal, quotes, komentar, export dan CRLF tanpa ekspansi shell", () => {
  const values = parseEnv('\uFEFF# komentar\r\nGOOGLE_CLIENT_ID=123-shared.apps.googleusercontent.com # note\r\nexport VALUE="$(do_not_execute) # literal"\nSINGLE=\'literal $HOME\'\nEMPTY=\n');
  assert.equal(values.GOOGLE_CLIENT_ID, shared);
  assert.equal(values.VALUE, "$(do_not_execute) # literal");
  assert.equal(values.SINGLE, "literal $HOME");
  assert.equal(values.EMPTY, "");
  assert.throws(() => parseEnv("INVALID LINE SECRET_SENTINEL"), error => /baris 1/.test(error.message) && !error.message.includes("SECRET_SENTINEL"));
});

test("client bersama dapat dioverride per browser; setting lainnya/source tidak dimutasi", () => {
  const before = structuredClone(CONFIG);
  const config = applyOAuthEnv(CONFIG, { GOOGLE_CLIENT_ID: shared, GOOGLE_CHROME_CLIENT_ID: chrome, GOOGLE_FIREFOX_CLIENT_ID: "  " });
  assert.equal(config.drive.chrome.clientId, chrome);
  assert.equal(config.drive.firefox.clientId, shared);
  assert.equal(config.drive.chrome.redirectUri, CONFIG.drive.chrome.redirectUri);
  assert.equal(config.videoBudgetBytes, CONFIG.videoBudgetBytes);
  assert.deepEqual(CONFIG, before);
});

test("validasi ID/redirect menolak nilai salah tanpa mencetak nilai credentials", () => {
  assert.throws(() => applyOAuthEnv(CONFIG, { GOOGLE_CLIENT_ID: "SECRET_SENTINEL" }), error => /GOOGLE_CLIENT_ID/.test(error.message) && !error.message.includes("SECRET_SENTINEL"));
  for (const url of ["javascript:SECRET_SENTINEL", "http://example.com/callback", "https://user:SECRET_SENTINEL@example.com/"]) {
    assert.throws(() => applyOAuthEnv(CONFIG, { GOOGLE_CHROME_REDIRECT_URI: url }), error => /REDIRECT_URI/.test(error.message) && !error.message.includes("SECRET_SENTINEL"));
  }
  const config = applyOAuthEnv(CONFIG, { GOOGLE_FIREFOX_REDIRECT_URI: "http://127.0.0.1/mozoauth2/test" });
  assert.equal(config.drive.firefox.redirectUri, "http://127.0.0.1/mozoauth2/test");
});

test(".env opsional, shell mengoverride file, dan secret/variabel lain tidak masuk config", async () => temporary(async root => {
  assert.deepEqual(await buildConfig(root, {}), CONFIG);
  await writeFile(path.join(root, ".env"), `GOOGLE_CLIENT_ID=${shared}\nGOOGLE_FIREFOX_CLIENT_ID=${firefox}\nGOOGLE_CLIENT_SECRET=SECRET_SENTINEL\n`);
  const config = await buildConfig(root, { GOOGLE_CHROME_CLIENT_ID: chrome, UNRELATED_TOKEN: "SECRET_SENTINEL" });
  assert.equal(config.drive.chrome.clientId, chrome);
  assert.equal(config.drive.firefox.clientId, firefox);
  assert.doesNotMatch(JSON.stringify(config), /SECRET_SENTINEL|UNRELATED_TOKEN|CLIENT_SECRET/);
}));

test("staging memasukkan OAuth publik saja, mengecualikan env/key, dan mempertahankan config source", async () => temporary(async root => {
  await cp(path.join(PROJECT_ROOT, "extension"), path.join(root, "extension"), { recursive: true });
  const source = await readFile(path.join(root, "extension/config.js"), "utf8");
  await writeFile(path.join(root, ".env"), `GOOGLE_CLIENT_ID=${shared}\nGOOGLE_CLIENT_SECRET=SECRET_SENTINEL\n`);
  await writeFile(path.join(root, "extension/.env"), "SECRET_SENTINEL");
  await writeFile(path.join(root, "extension/lib/.env.local"), "SECRET_SENTINEL");
  await writeFile(path.join(root, "extension/lib/private.PEM"), "SECRET_SENTINEL");
  const destination = path.join(root, "dist/extension");
  await stageExtension(destination, { root, environment: {} });
  const output = await readFile(path.join(destination, "config.js"), "utf8");
  const { CONFIG: generated } = await import(`data:text/javascript;base64,${Buffer.from(output).toString("base64")}`);
  assert.equal(generated.drive.chrome.clientId, shared);
  assert.equal(generated.drive.firefox.clientId, shared);
  assert.doesNotMatch(output, /SECRET_SENTINEL|CLIENT_SECRET/);
  assert.equal(await readFile(path.join(root, "extension/config.js"), "utf8"), source);
  for (const file of [".env", "lib/.env.local", "lib/private.PEM"]) await assert.rejects(access(path.join(destination, file)), { code: "ENOENT" });
  assert.match(await readFile(path.join(destination, "LICENSE"), "utf8"), /MIT License/);
}));
