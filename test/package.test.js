import test from "node:test";
import assert from "node:assert";
import fs from "fs/promises";
import path from "path";
import * as sfc from "secure-file-check";

const TMP_DIR = "test_tmp_import";

async function createTempFile(name, buffer) {
  await fs.mkdir(TMP_DIR, { recursive: true });
  const filePath = path.join(TMP_DIR, name);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

test.after(async () => {
  await fs.rm(TMP_DIR, { recursive: true, force: true });
});

test("package import exposes validateFile", async () => {
  assert.equal(typeof sfc.validateFile, "function");
});

test("validateFile works via package import", async () => {
  const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);

  const file = await createTempFile("a.png", png);
  const res = await sfc.validateFile(file);

  assert.equal(res.ext, "png");
  assert.equal(res.suspicious, false);
});
