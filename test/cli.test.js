import test from "node:test";
import assert from "node:assert";
import fs from "fs/promises";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);

const TMP_DIR = "test_cli_tmp";
const BIN = path.join("bin", "cli.js");

// ===== SETUP =====
async function createTempFile(name, buffer) {
  await fs.mkdir(TMP_DIR, { recursive: true });
  const filePath = path.join(TMP_DIR, name);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

async function cleanup() {
  await fs.rm(TMP_DIR, { recursive: true, force: true });
}

test.after(async () => {
  await cleanup();
});

// ===== TESTS =====

test("CLI --file valid PNG", async () => {
  const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const file = await createTempFile("cli.png", png);

  const { stdout, stderr } = await exec("node", [BIN, `--file=${file}`]);
  // stdout should be a JSON object line
  const firstLine = stdout.trim().split('\n')[0];
  const obj = JSON.parse(firstLine);
  assert.equal(obj.file, file);
  assert.equal(obj.status, "valid");
});

test("CLI --file invalid extension", async () => {
  const file = await createTempFile("cli.exe", Buffer.from("test"));

  try {
    await exec("node", [BIN, `--file=${file}`]);
    assert.fail("Should have thrown");
  } catch (err) {
    // CLI no longer prints emoji markers; assert error reason present
    assert.ok(
      err.stderr.includes("Extension .exe not allowed") ||
        err.stderr.includes('"status":"invalid"')
    );
    assert.ok(err.code === 1);
  }
});

test("CLI --folder scan with JSON output", async () => {
  // ensure clean directory so only these files are scanned
  await cleanup();
  const f1 = await createTempFile("1.png", Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  const f2 = await createTempFile("2.jpg", Buffer.from([0xff,0xd8,0xff]));

  const { stdout } = await exec("node", [BIN, `--folder=${TMP_DIR}`, "--json"]);

  const results = JSON.parse(stdout);

  assert.equal(results.length, 2);
  assert.ok(results.every(r => ["valid","invalid"].includes(r.status)));
});

test("CLI --file with --log", async () => {
  const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const file = await createTempFile("log.png", png);
  const logFile = path.join(TMP_DIR, "scan.log");

  const { stdout } = await exec("node", [BIN, `--file=${file}`, `--log=${logFile}`]);

  const firstLine = stdout.trim().split('\n')[0];
  const obj = JSON.parse(firstLine);
  assert.equal(obj.file, file);
  assert.equal(obj.status, "valid");

  // check log file exists
  const logContent = await fs.readFile(logFile, "utf-8");
  assert.ok(logContent.includes("valid"));
});

test("CLI --folder with --ignore pattern", async () => {
  // ensure clean directory so only these files are scanned
  await cleanup();
  const f1 = await createTempFile("ok.png", Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  const f2 = await createTempFile("skip.png", Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));

  const { stdout } = await exec("node", [BIN, `--folder=${TMP_DIR}`, "--ignore=skip"]);

  // stdout contains per-file JSON lines; ensure ok.png present and skip.png absent
  assert.ok(stdout.includes('"file":"test_cli_tmp/ok.png"'));
  assert.ok(!stdout.includes('"file":"test_cli_tmp/skip.png"'));
});

test("CLI --ci produces machine JSON and exits 0", async () => {
  // clean and create a single valid file
  await cleanup();
  const file = await createTempFile("ci.png", Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));

  const { stdout, stderr } = await exec("node", [BIN, `--file=${file}`, "--ci"]);

  // ci implies machine JSON line for the file
  const firstLine = stdout.trim().split('\n')[0];
  const obj = JSON.parse(firstLine);
  assert.equal(obj.file, file);
  assert.equal(obj.status, "valid");
  // stderr should be empty in CI mode
  assert.equal(stderr, "");
});

test("CLI --report writes JSON report file", async () => {
  await cleanup();
  const f1 = await createTempFile("r1.png", Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  const f2 = await createTempFile("r2.jpg", Buffer.from([0xff,0xd8,0xff]));

  const reportPath = path.join(TMP_DIR, "report.json");

  const { stdout } = await exec("node", [BIN, `--folder=${TMP_DIR}`, `--report=${reportPath}`]);

  // report file should exist and be valid JSON array
  const content = await fs.readFile(reportPath, "utf-8");
  const arr = JSON.parse(content);
  assert.equal(Array.isArray(arr), true);
  assert.equal(arr.length, 2);
});