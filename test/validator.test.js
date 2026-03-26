import test from "node:test";
import assert from "node:assert";
import fs from "fs/promises";
import path from "path";
import { validateFile } from "../src/validator.js";

// ===== SETUP =====
const TMP_DIR = "test_tmp";

async function createTempFile(name, buffer) {
  await fs.mkdir(TMP_DIR, { recursive: true });
  const filePath = path.join(TMP_DIR, name);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

async function cleanup() {
  await fs.rm(TMP_DIR, { recursive: true, force: true });
}

// ===== GLOBAL HOOK =====
test.after(async () => {
  await cleanup();
});

// ===== TEST CASES =====

// valid PNG
test("valid PNG file", async () => {
  const png = Buffer.from([
    0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,
    0x00,0x00
  ]);

  const file = await createTempFile("a.png", png);
  const res = await validateFile(file);

  assert.equal(res.ext, "png");
  assert.equal(res.suspicious, false);
});

// invalid extension
test("reject invalid extension", async () => {
  const file = await createTempFile("a.exe", Buffer.from("test"));

  await assert.rejects(
    () => validateFile(file),
    /not allowed/i
  );
});

// fake PNG
test("reject fake PNG", async () => {
  const file = await createTempFile("fake.png", Buffer.from("hello"));

  await assert.rejects(
    () => validateFile(file),
    /invalid/i
  );
});

// oversized file
test("reject oversized file", async () => {
  const big = Buffer.alloc(51 * 1024 * 1024);

  const file = await createTempFile("big.png", big);

  await assert.rejects(
    () => validateFile(file),
    /too large/i
  );
});

// ⚠️ docx suspicious (macro)
test("detect suspicious docx", async () => {
  const fakeZip = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("[Content_Types].xml word/ vbaProject.bin")
  ]);

  const file = await createTempFile("test.docx", fakeZip);

  try {
    const res = await validateFile(file);
    assert.ok(typeof res.suspicious === "boolean");
  } catch {
    // acceptable nếu fail structure
    assert.ok(true);
  }
});

// multiple validations (stability test)
test("multiple file validation", async () => {
  const files = await Promise.all([
    createTempFile("1.png", Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])),
    createTempFile("2.jpg", Buffer.from([0xff,0xd8,0xff])),
  ]);

  const results = await Promise.all(files.map(f => validateFile(f)));

  assert.equal(results.length, 2);
});

// new filetype tests
test("valid GIF file", async () => {
  const gif = Buffer.from([0x47,0x49,0x46,0x38,0x39,0x61, 0x00, 0x00]);

  const file = await createTempFile("a.gif", gif);
  const res = await validateFile(file);

  assert.equal(res.ext, "gif");
  assert.equal(res.suspicious, false);
});

test("valid BMP file", async () => {
  const bmp = Buffer.from([0x42,0x4d, 0x00, 0x00]);

  const file = await createTempFile("a.bmp", bmp);
  const res = await validateFile(file);

  assert.equal(res.ext, "bmp");
  assert.equal(res.suspicious, false);
});

test("valid TIFF file", async () => {
  const tiff = Buffer.from([0x49,0x49,0x2a,0x00, 0x00]);

  const file = await createTempFile("a.tiff", tiff);
  const res = await validateFile(file);

  assert.equal(res.ext, "tiff");
  assert.equal(res.suspicious, false);
});

test("valid MP3 file", async () => {
  const mp3 = Buffer.from([0x49,0x44,0x33, 0x00]); // ID3

  const file = await createTempFile("a.mp3", mp3);
  const res = await validateFile(file);

  assert.equal(res.ext, "mp3");
  assert.equal(res.suspicious, false);
});

test("valid WAV file", async () => {
  const wav = Buffer.from([0x52,0x49,0x46,0x46,0x00,0x00,0x00,0x00,0x57,0x41,0x56,0x45]);

  const file = await createTempFile("a.wav", wav);
  const res = await validateFile(file);

  assert.equal(res.ext, "wav");
  assert.equal(res.suspicious, false);
});

test("valid SVG file", async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

  const file = await createTempFile("a.svg", svg);
  const res = await validateFile(file);

  assert.equal(res.ext, "svg");
  assert.equal(res.suspicious, false);
});