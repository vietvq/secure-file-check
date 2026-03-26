export async function readChunk(fd, start, length) {
  const buffer = Buffer.alloc(length);
  await fd.read(buffer, 0, length, start);
  return buffer;
}

export async function isPNG(fd) {
  const b = await readChunk(fd, 0, 8);
  return b.equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
}

export async function isJPEG(fd) {
  const b = await readChunk(fd, 0, 3);
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

export async function isPDF(fd) {
  const b = await readChunk(fd, 0, 4);
  return b.toString() === "%PDF";
}

export async function isZIP(fd) {
  const b = await readChunk(fd, 0, 4);
  return b[0] === 0x50 && b[1] === 0x4b;
}

export async function isGIF(fd) {
  const b = await readChunk(fd, 0, 6);
  const sig = b.toString('ascii');
  return sig === 'GIF87a' || sig === 'GIF89a';
}

export async function isBMP(fd) {
  const b = await readChunk(fd, 0, 2);
  return b[0] === 0x42 && b[1] === 0x4d; // 'BM'
}

export async function isTIFF(fd) {
  const b = await readChunk(fd, 0, 4);
  // little-endian II*\x00 or big-endian MM\x00*
  return (
    (b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0x00) ||
    (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0x00 && b[3] === 0x2a)
  );
}

export async function isMP3(fd) {
  const b = await readChunk(fd, 0, 3);
  // ID3 tag or frame sync 0xFF 0xFB (or 0xFF 0xF3 / 0xFF 0xF2)
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true; // 'ID3'
  const b2 = await readChunk(fd, 0, 2);
  return b2[0] === 0xff && (b2[1] & 0xe0) === 0xe0;
}

export async function isWAV(fd) {
  const b = await readChunk(fd, 0, 12);
  // 'RIFF' .... 'WAVE'
  return (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x41 && b[10] === 0x56 && b[11] === 0x45
  );
}

export async function isSVG(fd) {
  // read some initial bytes as text and look for an <svg tag
  const b = await readChunk(fd, 0, 512);
  const s = b.toString('utf8').toLowerCase();
  return s.includes('<svg');
}