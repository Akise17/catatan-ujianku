import path from "node:path";
import { stageExtension } from "./lib/build-config.mjs";

// Digunakan pengemas CRX; tidak menulis konfigurasi ke source extension/.
if (!process.argv[2]) throw new Error("Folder tujuan build wajib diberikan.");
await stageExtension(path.resolve(process.argv[2]));
