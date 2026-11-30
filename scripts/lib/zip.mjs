import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

// ZIP tanpa dependency/command OS agar build identik di Windows/macOS/Linux.
// File disimpan dengan metode STORE; paket extension ini berukuran kecil.
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function zipDirectory(directory) {
  const local = [];
  const central = [];
  let offset = 0;
  let count = 0;
  async function visit(relative = "") {
    const entries = (await readdir(path.join(directory, relative), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { await visit(name); continue; }
      if (!entry.isFile()) throw new Error(`Jenis file tidak didukung: ${name}`);
      const data = await readFile(path.join(directory, name));
      const encodedName = Buffer.from(name, "utf8");
      const crc = crc32(data);
      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0);
      header.writeUInt16LE(20, 4);
      header.writeUInt16LE(0x0800, 6); // UTF-8
      header.writeUInt16LE(0x0021, 12); // 1980-01-01; deterministik
      header.writeUInt32LE(crc, 14);
      header.writeUInt32LE(data.length, 18);
      header.writeUInt32LE(data.length, 22);
      header.writeUInt16LE(encodedName.length, 26);
      local.push(header, encodedName, data);
      const index = Buffer.alloc(46);
      index.writeUInt32LE(0x02014b50, 0);
      index.writeUInt16LE(20, 4);
      index.writeUInt16LE(20, 6);
      index.writeUInt16LE(0x0800, 8);
      index.writeUInt16LE(0x0021, 14);
      index.writeUInt32LE(crc, 16);
      index.writeUInt32LE(data.length, 20);
      index.writeUInt32LE(data.length, 24);
      index.writeUInt16LE(encodedName.length, 28);
      index.writeUInt32LE(offset, 42);
      central.push(index, encodedName);
      offset += header.length + encodedName.length + data.length;
      count++;
    }
  }
  await visit();
  const directoryData = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(directoryData.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directoryData, end]);
}
