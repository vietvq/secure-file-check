import fs from "fs/promises";
import path from "path";
import {
  isPNG,
  isJPEG,
  isPDF,
  isZIP,
  isGIF,
  isBMP,
  isTIFF,
  isMP3,
  isWAV,
  isSVG,
} from "./detectors.js";
import { parseZipEntries, validateOffice } from "./zip.js";
import { auditLog } from "./logger.js";

export async function validateFile(filePath, options = {}) {
  const {
    allowedTypes = [
      "png",
      "jpg",
      "jpeg",
      "pdf",
      "docx",
      "xlsx",
      "gif",
      "bmp",
      "tiff",
      "mp3",
      "wav",
      "svg",
    ],
    maxSize = 50 * 1024 * 1024,
    detectSuspicious = true,
  } = options;

  const ext = path.extname(filePath).slice(1).toLowerCase();

  const stat = await fs.stat(filePath);

  try {
    if (!allowedTypes.includes(ext)) {
      throw new Error(`Extension .${ext} not allowed`);
    }

    if (stat.size > maxSize) {
      throw new Error("File too large");
    }

    const fd = await fs.open(filePath, "r");

    let valid = false;
    let suspicious = false;

    try {
      switch (ext) {
        case "png":
          valid = await isPNG(fd);
          break;

        case "jpg":
        case "jpeg":
          valid = await isJPEG(fd);
          break;

        case "pdf":
          valid = await isPDF(fd);
          break;

        case "gif":
          valid = await isGIF(fd);
          break;

        case "bmp":
          valid = await isBMP(fd);
          break;

        case "tiff":
        case "tif":
          valid = await isTIFF(fd);
          break;

        case "mp3":
          valid = await isMP3(fd);
          break;

        case "wav":
          valid = await isWAV(fd);
          break;

        case "svg":
          valid = await isSVG(fd);
          break;

        case "docx":
        case "xlsx":
          if (!(await isZIP(fd))) break;

          const entries = await parseZipEntries(fd, stat.size);
          valid = validateOffice(entries, ext);

          if (detectSuspicious) {
            suspicious = entries.some((e) =>
              e.toLowerCase().includes("vbaproject.bin")
            );
          }
          break;
      }

      // If the extension is allowed but we don't have a specific
      // content detector for it, accept by extension only. This
      // lets users whitelist arbitrary extensions (e.g. `--allow=js`).
      const detectorHandled = [
        "png",
        "jpg",
        "jpeg",
        "pdf",
        "gif",
        "bmp",
        "tiff",
        "tif",
        "mp3",
        "wav",
        "svg",
        "docx",
        "xlsx",
      ].includes(ext);

      if (!valid && !detectorHandled) {
        valid = true;
      }
    } finally {
      await fd.close();
    }

    if (!valid) {
      throw new Error("File content invalid");
    }

    await auditLog({
      file: filePath,
      status: "valid",
      ext,
      size: stat.size,
      suspicious,
    });

    return {
      ext,
      size: stat.size,
      suspicious,
    };
  } catch (err) {
    await auditLog({
      file: filePath,
      status: "invalid",
      ext,
      size: stat.size,
      reason: err.message,
    });

    throw err;
  }
}