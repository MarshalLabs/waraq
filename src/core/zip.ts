/** A plain zip file (no compression), enough for a folder of spreadsheets. */
import { crc32 } from "node:zlib";
export function zip(files: { name: string; body: string | Buffer }[]): Buffer {
  const parts: Buffer[] = [], list: Buffer[] = []; let at = 0;
  for (const f of files) {
    const name = Buffer.from(f.name), body = Buffer.isBuffer(f.body) ? f.body : Buffer.from(f.body), h = Buffer.alloc(30), c = Buffer.alloc(46), sum = crc32(body);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt32LE(0x5a210000, 10); h.writeUInt32LE(sum, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(body.length, 22); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42);
    parts.push(h, name, body); list.push(c, name); at += h.length + name.length + body.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
