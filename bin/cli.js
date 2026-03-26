#!/usr/bin/env node
import fs from "fs/promises";
import path from "path";
import os from "os";
import { validateFile } from "../src/validator.js";
import { initLogger } from "../src/logger.js";

// ===== ARG =====
const args = process.argv.slice(2);

const fileArg = args.find((a) => a.startsWith("--file="));
const folderArg = args.find((a) => a.startsWith("--folder="));
const allowArg = args.find((a) => a.startsWith("--allow="));
const ignoreArg = args.find((a) => a.startsWith("--ignore="));
const logArg = args.find((a) => a.startsWith("--log="));
const reportArg = args.find((a) => a.startsWith("--report="));
const quietMode = args.includes("--quiet");
const ciMode = args.includes("--ci");

let jsonMode = args.includes("--json");
let failFast = args.includes("--fail-fast");
let streamMode = false; // per-file JSON streaming
const isQuiet = quietMode || ciMode;
const parallelArg = args.find((a) => a.startsWith("--parallel="));

// `--ci` enables per-file streaming JSON, fail-fast, and quiet output
if (ciMode) {
  streamMode = true;
  failFast = true;
}

// ===== INIT LOGGER =====
initLogger({
  file: logArg ? logArg.split("=")[1] : null,
  quiet: isQuiet,
});

// ===== CONFIG =====
const allowedTypes = allowArg
  ? allowArg.split("=")[1].split(",")
  : undefined;

const ignorePatterns = ignoreArg
  ? ignoreArg.split("=")[1].split(",")
  : [];

const concurrency = parallelArg
  ? parseInt(parallelArg.split("=")[1])
  : os.cpus().length;

// ===== HELPERS =====
function isIgnored(filePath) {
  return ignorePatterns.some((p) => filePath.includes(p));
}

async function walkDir(dir) {
  const results = [];
  const stack = [dir];
  const seen = new Set();

  while (stack.length) {
    const current = stack.pop();

    let realCurrent;
    try {
      realCurrent = await fs.realpath(current);
    } catch (e) {
      realCurrent = current;
    }

    if (seen.has(realCurrent)) continue;
    seen.add(realCurrent);

    let list;
    try {
      list = await fs.readdir(current, { withFileTypes: true });
    } catch (e) {
      // permission denied or not a directory -> skip
      continue;
    }

    for (const f of list) {
      const fullPath = path.join(current, f.name);

      if (isIgnored(fullPath)) continue;

      if (f.isDirectory()) {
        stack.push(fullPath);
      } else if (f.isSymbolicLink()) {
        // resolve symlink target and only traverse directories to avoid cycles
        try {
          const targetReal = await fs.realpath(fullPath);
          const stat = await fs.stat(targetReal);
          if (stat.isDirectory()) stack.push(targetReal);
          else results.push(fullPath);
        } catch (e) {
          // broken symlink or permission issue -> skip
          continue;
        }
      } else {
        results.push(fullPath);
      }
    }
  }

  return results;
}

async function runWithConcurrency(tasks, limit) {
  const results = [];
  let index = 0;

  async function worker() {
    while (index < tasks.length) {
      const i = index++;
      results[i] = await tasks[i]();
    }
  }

  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

// ===== MAIN =====
async function run() {
  let files = [];

  if (fileArg) {
    files = [fileArg.split("=")[1]];
  } else if (folderArg) {
    files = await walkDir(folderArg.split("=")[1]);
  } else {
    console.error("Usage: secure-file-check --file=path OR --folder=path");
    process.exit(1);
  }

  const tasks = files.map((file) => async () => {
    try {
      const res = await validateFile(file, { allowedTypes });

      const out = { file, status: "valid", ...res };
      // Emit per-file JSON when in streaming mode or not using --json
      if (streamMode || !jsonMode) console.log(JSON.stringify(out));

      return out;
    } catch (err) {
      const out = { file, status: "invalid", error: err.message };

      // human-friendly audit on stderr unless quiet/CI
      if (!isQuiet) console.error(`${file} -> ${err.message}`);

      if (streamMode || !jsonMode) console.log(JSON.stringify(out));

      if (failFast) {
        // immediate exit on first failure (useful in CI)
        process.exit(1);
      }

      return out;
    }
  });

  const results = await runWithConcurrency(tasks, concurrency);

  const hasError = results.some((r) => r.status === "invalid");

  // write a report file if requested
  if (reportArg) {
    try {
      const reportPath = reportArg.split("=")[1];
      await fs.writeFile(reportPath, JSON.stringify(results, null, 2));
    } catch (e) {
      if (!isQuiet) console.error("Failed to write report:", e.message);
    }
  }

  if (!isQuiet) {
    if (jsonMode) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log("\n--- Summary ---");
      console.log(`Total: ${results.length}`);
      console.log(`Invalid: ${results.filter((r) => r.status === "invalid").length}`);
    }
  }

  process.exit(hasError ? 1 : 0);
}

run();