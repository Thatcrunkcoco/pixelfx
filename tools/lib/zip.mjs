// A minimal ZIP reader, so importing Sprite Fusion's effects needs no `unzip` (stock Windows has none, and Git
// for Windows does not put one on PATH). Covers what those ZIPs are: stored (0) or deflated (8) entries, no
// ZIP64, no encryption. A central directory is read from the end of the file, so entries interleaved with
// data descriptors still find their sizes.

import { inflateRawSync } from "node:zlib";

const EOCD = 0x06054b50, CENTRAL = 0x02014b50, LOCAL = 0x04034b50;

/** Every entry: { name, data (Buffer) }, directories left out. Throws on an unsupported archive. */
export function readZip(buffer) {
  // end of central directory: search back over the (possibly empty) comment, at most 64 KiB + 22 bytes
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 0xffff); i--) {
    if (buffer.readUInt32LE(i) === EOCD) { end = i; break; }
  }
  if (end < 0) throw new Error("not a ZIP file: no end of central directory");
  const count = buffer.readUInt16LE(end + 10);
  // ZIP64's central directory lives at 0xFFFFFFFF offsets; these archives are small and never use it
  let at = buffer.readUInt32LE(end + 16);
  if (at === 0xffffffff) throw new Error("ZIP64 archives are not supported");

  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buffer.readUInt32LE(at) !== CENTRAL) throw new Error(`corrupt ZIP: no central header for entry ${n}`);
    const method = buffer.readUInt16LE(at + 10);
    const compressed = buffer.readUInt32LE(at + 20);
    const size = buffer.readUInt32LE(at + 24);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith("/")) continue; // a directory

    if (buffer.readUInt32LE(local) !== LOCAL) throw new Error(`corrupt ZIP: no local header for ${name}`);
    const dataAt = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const raw = buffer.subarray(dataAt, dataAt + compressed);
    if (method === 0) entries.push({ name, data: Buffer.from(raw) });
    else if (method === 8) entries.push({ name, data: inflateRawSync(raw) });
    else throw new Error(`${name}: compression method ${method} is not supported`);
    if (size !== entries[entries.length - 1].data.length) throw new Error(`${name}: size mismatch`);
  }
  return entries;
}
