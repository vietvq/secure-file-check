import fs from "fs/promises";

let logFilePath = null;
let logQuiet = false;

export function initLogger(options = {}) {
  logFilePath = options.file || null;
  logQuiet = !!options.quiet;
}

export async function auditLog(entry) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
  };

  const line = JSON.stringify(logEntry) + "\n";

  // console -> use stderr so structured stdout (e.g. JSON mode) isn't polluted
  if (!logQuiet) console.error(line.trim());

  // file (optional)
  if (logFilePath) {
    try {
      await fs.appendFile(logFilePath, line);
    } catch (err) {
      if (!logQuiet) console.error("Logger error:", err.message);
    }
  }
}