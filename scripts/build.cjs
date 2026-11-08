#!/usr/bin/env node
// Cross-platform release builder: node scripts/build.cjs [google|chrome|firefox|all]
// Recreates dist/<target>/ as a clean unpacked extension and dist/MindFulCloud-<target>.zip.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const root = path.join(__dirname, "..");
const dist = path.join(root, "dist");
const ITEMS = ["background.js", "content.js", "icons", "popup", "shared", "styles"];
const TARGETS = { google: "chrome", chrome: "chrome", firefox: "firefox" };

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  if (typeof zlib.crc32 === "function") return zlib.crc32(buffer) >>> 0;
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function listFiles(dir, base = dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
    });
}

// Minimal ZIP writer (deflate, forward-slash paths) so stores accept the archive.
function writeZip(sourceDir, zipPath) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const relative of listFiles(sourceDir)) {
    const name = Buffer.from(relative.split(path.sep).join("/"));
    const data = fs.readFileSync(path.join(sourceDir, relative));
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0x00210000, 10); // 1980-01-01 00:00 for reproducible output
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0x00210000, 12);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  fs.writeFileSync(zipPath, Buffer.concat([...locals, ...centrals, end]));
}

function build(target) {
  const stage = path.join(dist, target);
  const zip = path.join(dist, `MindFulCloud-${target}.zip`);
  if (path.dirname(stage) !== dist)
    throw new Error(`Refusing to write outside dist: ${stage}`);

  fs.rmSync(stage, { recursive: true, force: true });
  fs.rmSync(zip, { force: true });
  fs.mkdirSync(stage, { recursive: true });
  fs.copyFileSync(
    path.join(root, `manifest.${TARGETS[target]}.json`),
    path.join(stage, "manifest.json"),
  );
  for (const item of ITEMS) {
    fs.cpSync(path.join(root, item), path.join(stage, item), { recursive: true });
  }
  writeZip(stage, zip);
  console.log(`Built dist/${target}/ and dist/MindFulCloud-${target}.zip`);
}

const requested = process.argv[2] || "all";
if (requested !== "all" && !TARGETS[requested]) {
  console.error(`Unknown target "${requested}". Use google, chrome, firefox, or all.`);
  process.exit(1);
}
for (const target of requested === "all" ? Object.keys(TARGETS) : [requested]) {
  build(target);
}
