import cloudinary from "../config/cloudinary.js";
import fs from "fs";
import path from "path";
import { compressImage, compressVideo } from "./compressMedia.js";
import {
  uploadToR2,
  uploadDualMediaToR2,
  resolveMediaFolders,
  isR2Configured,
} from "../services/r2Service.js";

const DEFAULT_CLOUD_NAME = "dhqc0n23k";
const DEFAULT_API_KEY = "147858671311895";
const DEFAULT_API_SECRET = "w9w03p-pKz3WLq4W6TykTn1ByiU";

/**
 * Universal upload utility that targets Cloudflare R2 (with separate original/ and optimized/ storage)
 * when configured, with Cloudinary fallback for rollback compatibility.
 */
export const uploadToCloudinary = async (filePath, options = {}) => {
  const normalizedOptions = typeof options === "string" ? { folder: options } : options || {};

  // If Cloudflare R2 is configured, route upload to R2
  if (isR2Configured()) {
    const ext = path.extname(normalizedOptions.originalName || filePath || "").toLowerCase();
    const isNonPdfRaw = normalizedOptions.resource_type === "raw" && ext !== ".pdf";

    if (isNonPdfRaw) {
      const folders = resolveMediaFolders(normalizedOptions.folder);
      console.log(`[STORAGE] Uploading raw file to Cloudflare R2 (${folders.original}): ${filePath}`);
      return await uploadToR2(filePath, {
        ...normalizedOptions,
        folder: folders.original,
        skipCompression: true,
      });
    }

    console.log(`[STORAGE] Uploading dual original + optimized media to Cloudflare R2: ${filePath}`);
    return await uploadDualMediaToR2(filePath, normalizedOptions);
  }

  console.log(`[STORAGE] R2 not fully configured. Falling back to Cloudinary: ${filePath}`);

  const {
    folder = "church",
    resource_type = "auto",
    public_id,
    skipCompression = false,
    ...restOptions
  } = normalizedOptions;

  if (!filePath) {
    throw new Error("No file path provided");
  }

  let finalFilePath = filePath;
  let originalSize = 0;
  let compressedSize = 0;
  let isCompressed = false;

  try {
    originalSize = fs.statSync(filePath).size;
    compressedSize = originalSize;
  } catch (e) {
    console.warn("Could not stat initial file:", e.message);
  }

  if (!skipCompression) {
    try {
      if (resource_type === "image") {
        const result = await compressImage(filePath);
        finalFilePath = result.filePath;
        originalSize = result.originalSize;
        compressedSize = result.compressedSize;
        isCompressed = result.isCompressed;
      } else if (resource_type === "video") {
        const result = await compressVideo(filePath);
        finalFilePath = result.filePath;
        originalSize = result.originalSize;
        compressedSize = result.compressedSize;
        isCompressed = result.isCompressed;
      }
    } catch (err) {
      console.error("Compression error, proceeding with original:", err);
      finalFilePath = filePath;
      isCompressed = false;
    }
  }

  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME || DEFAULT_CLOUD_NAME;
  const api_key = process.env.CLOUDINARY_API_KEY || DEFAULT_API_KEY;
  const api_secret = process.env.CLOUDINARY_API_SECRET || DEFAULT_API_SECRET;

  try {
    const result = await cloudinary.uploader.upload(finalFilePath, {
      cloud_name,
      api_key,
      api_secret,
      folder,
      resource_type,
      use_filename: true,
      unique_filename: true,
      ...(public_id ? { public_id } : {}),
      ...restOptions,
    });

    if (!result || !result.secure_url) {
      throw new Error("Invalid Cloudinary response: missing secure_url");
    }

    const savings = Math.max(0, originalSize - compressedSize);
    const savingsPercentage = originalSize > 0 ? Math.round((savings / originalSize) * 100) : 0;

    let status = "Uploaded";
    if (isCompressed) status = "Compressed";
    else if (resource_type !== "raw") status = "Already Optimized";

    return {
      url: result.secure_url,
      originalUrl: result.secure_url,
      optimizedUrl: result.secure_url,
      optimized_url: result.secure_url,
      public_id: result.public_id,
      key: result.public_id,
      optimizedKey: result.public_id,
      resource_type: result.resource_type,
      format: result.format,
      folder: result.folder || folder,
      originalSize,
      compressedSize,
      savings,
      savingsPercentage,
      status,
      bytes: result.bytes,
      width: result.width,
      height: result.height,
      duration: result.duration,
    };
  } finally {
    if (isCompressed && fs.existsSync(finalFilePath) && finalFilePath !== filePath) {
      try {
        fs.unlinkSync(finalFilePath);
      } catch (e) {
        /* ignore */
      }
    }
  }
};

export default uploadToCloudinary;
