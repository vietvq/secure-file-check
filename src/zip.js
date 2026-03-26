export async function parseZipEntries(fd, fileSize) {
  const readSize = Math.min(65536, fileSize);
  const tail = Buffer.alloc(readSize);

  await fd.read(tail, 0, readSize, fileSize - readSize);

  const sig = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const idx = tail.lastIndexOf(sig);

  if (idx === -1) {
    throw new Error("Invalid ZIP (no EOCD)");
  }

  const centralDirOffset = tail.readUInt32LE(idx + 16);
  const header = Buffer.alloc(4096);

  await fd.read(header, 0, 4096, centralDirOffset);

  const entries = [];
  let i = 0;

  while (i < header.length - 46) {
    if (header[i] !== 0x50 || header[i + 1] !== 0x4b) break;

    const fileNameLength = header.readUInt16LE(i + 28);
    const extraLength = header.readUInt16LE(i + 30);
    const commentLength = header.readUInt16LE(i + 32);

    const nameStart = i + 46;
    const nameEnd = nameStart + fileNameLength;

    const name = header.slice(nameStart, nameEnd).toString("utf-8");
    entries.push(name);

    i = nameEnd + extraLength + commentLength;
  }

  return entries;
}

export function validateOffice(entries, type) {
  if (!entries.includes("[Content_Types].xml")) return false;

  if (type === "docx") {
    return entries.some((e) => e.startsWith("word/"));
  }

  if (type === "xlsx") {
    return entries.some((e) => e.startsWith("xl/"));
  }

  return false;
}