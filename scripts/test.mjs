import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Hindari ekspansi wildcard shell yang berbeda di cmd.exe dan Unix.
const directory = new URL("../tests/", import.meta.url);
const files = (await readdir(directory)).filter(name => name.endsWith(".test.js")).sort();
const result = spawnSync(process.execPath, ["--test", ...files.map(name => fileURLToPath(new URL(name, directory)))], { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
