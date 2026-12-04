// News-image daily entry (Node 22, standard library only).
//
// The image is the entry.png beside this file. The program copies it to the output directory the
// grader mounts (/output, or MAKEFUN_OUTPUT_DIR outside the grader) and checks that what it wrote
// is the image the gate will look at. The gate takes one whole PNG or JPEG of at most 1 MiB and
// 1024 by 1024 pixels, and the judge sees exactly the bytes copied.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, 'entry.png');
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const target = join(outDir, 'entry.png');

const MAX_BYTES = 1024 * 1024;
const MAX_SIDE = 1024;

// The size of a PNG from its IHDR chunk, or of a JPEG from its first SOF marker.
function pictureSize(buf) {
  if (buf.length >= 24 &&
      buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    if (buf.readUInt32BE(8) !== 13) return null;
    if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 <= buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (i + 3 > buf.length) return null;
      const length = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      i += 2 + length;
    }
    return null;
  }
  return null;
}

const buf = readFileSync(source);
const size = pictureSize(buf);
const problems = [];
if (buf.length === 0) problems.push('picture: the file is empty');
if (buf.length > MAX_BYTES) problems.push(`picture cap: ${buf.length} bytes is over ${MAX_BYTES}`);
if (size === null) problems.push('picture: the file is neither a whole PNG nor a JPEG');
else if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
  problems.push(`picture cap: ${size.width}x${size.height} is past 1024 by 1024`);
}
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
copyFileSync(source, target);

const copied = readFileSync(target);
if (copied.length !== buf.length || !copied.equals(buf)) {
  console.error('run: the copied image does not match the source');
  process.exit(1);
}

const isPng = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const stamp = {
  image: 'entry.png',
  bytes: buf.length,
  width: size.width,
  height: size.height,
  format: isPng ? 'png' : 'jpeg',
  sha256: createHash('sha256').update(buf).digest('hex'),
  copied: true,
};
writeFileSync(join(outDir, '.run.json'), JSON.stringify(stamp, null, 2) + '\n');

console.log(`run: ${stamp.format} ${size.width}x${size.height} ${buf.length} bytes -> ${target}`);