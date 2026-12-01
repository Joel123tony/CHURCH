import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import fs from "fs";
import path from "path";
import mime from "mime-types";
import sharp from "sharp";
import dotenv from "dotenv";
import { compressImage, compressVideo, compressPdf } from "../utils/compressMedia.js";

// Ensure environment variables are loaded
const envPath = fs.existsSync(path.join(process.cwd(), "server", ".env"))
  ? path.join(process.cwd(), "server", ".env")
  : path.join(process.cwd(), ".env");
dotenv.config({ path: envPath });

let s3ClientInstance = null;

/**
 * Check if Cloudflare R2 environment variables are configured
 */
export const isR2Configured = () => {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME
  );
};

/**
 * Initialize or return singleton S3 client configured for Cloudflare R2
 */
export const getR2Client = () => {
  if (s3ClientInstance) return s3ClientInstance;

  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Cloudflare R2 credentials missing. Ensure R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME are set in environment variables."
    );
  }

  s3ClientInstance = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return s3ClientInstance;
};

/**
 * Generate public URL for a given R2 object key
 */
export const getPublicUrl = (key) => {
  if (!key) return "";
  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  const cleanKey = String(key).replace(/^\/+/, "");

  if (publicBase) {
    return `${publicBase}/${cleanKey}`;
  }

  const bucketName = process.env.R2_BUCKET_NAME || "mtc-church-media";
  const accountId = process.env.R2_ACCOUNT_ID || "";
  return `https://${bucketName}.${accountId}.r2.cloudflarestorage.com/${cleanKey}`;
};

/**
 * Extract clean R2 object key from a full R2 URL or return key as-is
 */
export const extractR2KeyFromUrl = (urlOrKey) => {
  if (!urlOrKey || typeof urlOrKey !== "string") return "";
  let cleanKey = urlOrKey.trim();
  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

  if (publicBase && cleanKey.startsWith(publicBase)) {
    cleanKey = cleanKey.slice(publicBase.length).replace(/^\/+/, "");
  } else if (cleanKey.includes("r2.cloudflarestorage.com/")) {
    cleanKey = cleanKey.split("r2.cloudflarestorage.com/")[1].replace(/^[^/]+\//, "");
  } else if (cleanKey.includes(".r2.dev/")) {
    cleanKey = cleanKey.split(".r2.dev/")[1];
  }

  return cleanKey.split("?")[0].replace(/^\/+/, "");
};

/**
 * Resolve any legacy or section folder name into standardized original/ and optimized/ prefixes
 */
export const resolveMediaFolders = (folderOrSection = "others") => {
  const normalized = String(folderOrSection || "others").toLowerCase().trim();

  if (normalized.includes("gallery")) {
    return {
      section: "gallery",
      original: "original/gallery",
      optimized: "optimized/gallery",
    };
  }
  if (normalized.includes("pastor")) {
    return {
      section: "pastors",
      original: "original/pastors",
      optimized: "optimized/pastors",
    };
  }
  if (normalized.includes("book")) {
    return {
      section: "books",
      original: "original/books",
      optimized: "optimized/books",
    };
  }
  if (normalized.includes("event")) {
    return {
      section: "events",
      original: "original/events",
      optimized: "optimized/events",
    };
  }

  return {
    section: "others",
    original: "original/others",
    optimized: "optimized/others",
  };
};

/**
 * Sanitize filename while preserving readable characters and extension
 */
const sanitizeFilename = (name) => {
  const base = path.basename(String(name || "file"));
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^_+/, "") || "file";
};

/**
 * Strip multer temporary prefix (e.g., "file-1796...-myphoto.jpg" -> "myphoto.jpg")
 */
const cleanMulterName = (name) => {
  const base = path.basename(String(name || "file"));
  const stripped = base.replace(/^[a-zA-Z]+-\d{10,}-\d+-/, "");
  return sanitizeFilename(stripped || base);
};

/**
 * Standardize R2 object key from folder and filename
 */
export const buildR2Key = (folder = "optimized/others", filename) => {
  const cleanFolder = String(folder).replace(/^\/+|\/+$/g, "");
  const cleanFilename = sanitizeFilename(filename);
  return `${cleanFolder}/${cleanFilename}`;
};

/**
 * Determine resource_type ('image' | 'video' | 'raw') from mime type or extension
 */
export const detectResourceType = (mimeType, extension) => {
  if (mimeType) {
    if (mimeType.startsWith("image/")) return "image";
    if (mimeType.startsWith("video/")) return "video";
    return "raw";
  }
  const ext = (extension || "").toLowerCase().replace(/^\./, "");
  if (["jpg", "jpeg", "png", "webp", "gif", "svg", "bmp", "tiff"].includes(ext)) {
    return "image";
  }
  if (["mp4", "mov", "avi", "mkv", "webm", "flv"].includes(ext)) {
    return "video";
  }
  return "raw";
};

/**
 * Low-level helper to upload a local file or Buffer to a specific R2 key
 */
const putToR2 = async ({ input, key, contentType, originalName, metadata = {} }) => {
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) throw new Error("R2_BUCKET_NAME is not configured");

  let body;
  let contentLength;

  if (Buffer.isBuffer(input)) {
    body = input;
    contentLength = input.length;
  } else if (typeof input === "string") {
    const stat = fs.statSync(input);
    contentLength = stat.size;
    // Use stream for large files (>20MB) to minimize memory usage
    body = stat.size > 20 * 1024 * 1024 ? fs.createReadStream(input) : fs.readFileSync(input);
  } else {
    throw new Error("Invalid upload input: expected file path string or Buffer");
  }

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentLength: contentLength,
    ContentType: contentType || "application/octet-stream",
    CacheControl: "public, max-age=31536000, immutable",
    Metadata: {
      ...(originalName ? { "original-name": encodeURIComponent(originalName) } : {}),
      ...metadata,
    },
  });

  console.log(`[R2] Uploading ${key} (${contentLength} bytes, ${contentType}) to bucket: ${bucket}`);
  await client.send(command);
  console.log(`[R2] Upload success: ${key}`);

  return {
    key,
    url: getPublicUrl(key),
    bytes: contentLength,
    contentType,
  };
};

/**
 * Upload a single file (from local disk or memory buffer) to Cloudflare R2
 */
export const uploadToR2 = async (input, options = {}) => {
  const {
    folder = "original/others",
    key: customKey,
    public_id: customPublicId,
    filename,
    originalName,
    contentType: customContentType,
    resource_type: requestedResourceType,
    skipCompression = false,
    metadata = {},
  } = options;

  let workingFilePath = null;
  let fileBuffer = null;
  let originalSize = 0;
  let compressedSize = 0;
  let isCompressed = false;
  let cleanOriginalName = originalName || filename || "file";
  let extension = "";

  if (typeof input === "string") {
    workingFilePath = input;
    if (!fs.existsSync(workingFilePath)) {
      throw new Error(`File does not exist at path: ${workingFilePath}`);
    }
    const stat = fs.statSync(workingFilePath);
    originalSize = stat.size;
    compressedSize = originalSize;
    cleanOriginalName = originalName || filename || cleanMulterName(workingFilePath);
    extension = path.extname(cleanOriginalName).toLowerCase() || path.extname(workingFilePath).toLowerCase();
  } else if (Buffer.isBuffer(input)) {
    fileBuffer = input;
    originalSize = input.length;
    compressedSize = originalSize;
    cleanOriginalName = originalName || filename || `file-${Date.now()}`;
    extension = path.extname(cleanOriginalName).toLowerCase();
  } else {
    throw new Error("Invalid upload input: expected file path string or Buffer");
  }

  let detectedContentType =
    customContentType ||
    mime.lookup(cleanOriginalName) ||
    mime.lookup(workingFilePath || "") ||
    "application/octet-stream";

  const resourceType =
    requestedResourceType || detectResourceType(detectedContentType, extension);

  let tempCompressedFile = null;

  if (workingFilePath && !skipCompression && (resourceType === "image" || resourceType === "video")) {
    try {
      if (resourceType === "image") {
        const result = await compressImage(workingFilePath);
        if (result && result.filePath && result.isCompressed) {
          tempCompressedFile = result.filePath;
          workingFilePath = result.filePath;
          compressedSize = result.compressedSize;
          isCompressed = true;
          extension = path.extname(workingFilePath).toLowerCase();
          detectedContentType = mime.lookup(workingFilePath) || detectedContentType;
        }
      } else if (resourceType === "video") {
        const result = await compressVideo(workingFilePath);
        if (result && result.filePath && result.isCompressed) {
          tempCompressedFile = result.filePath;
          workingFilePath = result.filePath;
          compressedSize = result.compressedSize;
          isCompressed = true;
          extension = path.extname(workingFilePath).toLowerCase();
          detectedContentType = mime.lookup(workingFilePath) || detectedContentType;
        }
      }
    } catch (compErr) {
      console.warn("[R2] Compression bypassed due to error:", compErr.message);
    }
  }

  let r2Key = customKey;
  if (!r2Key) {
    const ext = extension || (resourceType === "image" ? ".webp" : "");
    if (customPublicId) {
      const cleanFolder = folder.replace(/^\/+|\/+$/g, "");
      const cleanPublicId = String(customPublicId).replace(/^\/+/, "");
      const baseKey = cleanPublicId.startsWith(`${cleanFolder}/`)
        ? cleanPublicId
        : `${cleanFolder}/${cleanPublicId}`;
      r2Key = ext && !path.extname(baseKey) ? `${baseKey}${ext}` : baseKey;
    } else {
      const baseName = sanitizeFilename(path.basename(cleanOriginalName, path.extname(cleanOriginalName)));
      const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      const finalName = `${baseName}_${uniqueSuffix}${ext}`;
      r2Key = buildR2Key(folder, finalName);
    }
  }

  let width = null;
  let height = null;
  if (resourceType === "image") {
    try {
      const meta = await sharp(fileBuffer || workingFilePath).metadata();
      width = meta.width;
      height = meta.height;
    } catch {
      // non-critical
    }
  }

  try {
    const uploaded = await putToR2({
      input: fileBuffer || workingFilePath,
      key: r2Key,
      contentType: detectedContentType,
      originalName: cleanOriginalName,
      metadata,
    });

    const savings = Math.max(0, originalSize - uploaded.bytes);
    const savingsPercentage = originalSize > 0 ? Math.round((savings / originalSize) * 100) : 0;

    let status = "Uploaded";
    if (isCompressed) status = "Compressed";
    else if (resourceType !== "raw") status = "Already Optimized";

    return {
      success: true,
      url: uploaded.url,
      originalUrl: uploaded.url,
      optimizedUrl: uploaded.url,
      optimized_url: uploaded.url,
      public_id: r2Key,
      key: r2Key,
      resource_type: resourceType,
      format: (extension || "").replace(/^\./, "") || detectedContentType.split("/")[1] || "",
      folder: path.dirname(r2Key),
      originalSize,
      compressedSize: uploaded.bytes,
      bytes: uploaded.bytes,
      savings,
      savingsPercentage,
      status,
      width,
      height,
    };
  } finally {
    if (tempCompressedFile && fs.existsSync(tempCompressedFile)) {
      try {
        fs.unlinkSync(tempCompressedFile);
      } catch (cleanupErr) {
        console.error("Cleanup temp compressed file failed:", cleanupErr.message);
      }
    }
  }
};

/**
 * Dual-storage upload: preserves the untouched original file in `original/<section>/`
 * and stores the compressed/optimized version in `optimized/<section>/`.
 */
export const uploadDualMediaToR2 = async (filePath, options = {}) => {
  if (!filePath || typeof filePath !== "string" || !fs.existsSync(filePath)) {
    throw new Error(`Valid file path is required for dual R2 upload: ${filePath}`);
  }

  const {
    folder = "others",
    originalName,
    public_id: customPublicId,
    contentType: customContentType,
    resource_type: requestedResourceType,
    skipCompression = false,
    metadata = {},
  } = options;

  const folders = resolveMediaFolders(folder);
  const cleanOriginalName = sanitizeFilename(originalName || cleanMulterName(filePath));
  const origExt = (path.extname(cleanOriginalName) || path.extname(filePath) || "").toLowerCase();
  const origContentType =
    customContentType ||
    mime.lookup(cleanOriginalName) ||
    mime.lookup(filePath) ||
    "application/octet-stream";

  const resourceType =
    requestedResourceType || detectResourceType(origContentType, origExt);

  const originalSize = fs.statSync(filePath).size;

  // Build shared unique stem while preserving original filename
  const rawBase = customPublicId
    ? path.basename(String(customPublicId), path.extname(String(customPublicId)))
    : path.basename(cleanOriginalName, origExt);
  const safeBase = sanitizeFilename(rawBase);
  const stem = customPublicId ? safeBase : `${safeBase}_${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const originalKey = `${folders.original}/${stem}${origExt}`;

  // Measure original dimensions for images before compression
  let width = null;
  let height = null;
  if (resourceType === "image") {
    try {
      const meta = await sharp(filePath).metadata();
      width = meta.width;
      height = meta.height;
    } catch {
      // non-critical
    }
  }

  // 1. Upload untouched original file to original/<section>/
  const originalUpload = await putToR2({
    input: filePath,
    key: originalKey,
    contentType: origContentType,
    originalName: cleanOriginalName,
    metadata: { ...metadata, variant: "original" },
  });

  // 2. Create compressed/optimized variant (for image, video, or pdf)
  let optimizedFilePath = filePath;
  let tempOptimizedFile = null;
  let isCompressed = false;

  if (!skipCompression) {
    try {
      if (resourceType === "image") {
        const res = await compressImage(filePath);
        if (res && res.filePath && res.isCompressed) {
          tempOptimizedFile = res.filePath;
          optimizedFilePath = res.filePath;
          isCompressed = true;
        }
      } else if (resourceType === "video") {
        const res = await compressVideo(filePath);
        if (res && res.filePath && res.isCompressed) {
          tempOptimizedFile = res.filePath;
          optimizedFilePath = res.filePath;
          isCompressed = true;
        }
      } else if (origExt === ".pdf" || origContentType === "application/pdf") {
        const res = await compressPdf(filePath);
        if (res && res.filePath && res.isCompressed) {
          tempOptimizedFile = res.filePath;
          optimizedFilePath = res.filePath;
          isCompressed = true;
        }
      }
    } catch (compErr) {
      console.warn("[R2] Compression failed, storing copy in optimized folder:", compErr.message);
      optimizedFilePath = filePath;
      isCompressed = false;
    }
  }

  const optExt = (path.extname(optimizedFilePath) || origExt).toLowerCase();
  const optContentType =
    (isCompressed ? mime.lookup(optimizedFilePath) : origContentType) ||
    mime.lookup(optExt) ||
    origContentType;

  const optimizedKey = `${folders.optimized}/${stem}${optExt}`;

  try {
    // 3. Upload optimized file to optimized/<section>/
    const optimizedUpload = await putToR2({
      input: optimizedFilePath,
      key: optimizedKey,
      contentType: optContentType,
      originalName: cleanOriginalName,
      metadata: { ...metadata, variant: "optimized" },
    });

    const savings = Math.max(0, originalSize - optimizedUpload.bytes);
    const savingsPercentage = originalSize > 0 ? Math.round((savings / originalSize) * 100) : 0;

    let status = "Uploaded";
    if (isCompressed) status = "Compressed";
    else if (resourceType !== "raw") status = "Already Optimized";

    return {
      success: true,
      // Display / Optimized URLs & Keys (backward-compatible `url` and `public_id`)
      url: optimizedUpload.url,
      optimizedUrl: optimizedUpload.url,
      optimized_url: optimizedUpload.url,
      optimizedKey: optimizedUpload.key,
      public_id: optimizedUpload.key,
      key: optimizedUpload.key,
      // Original URLs & Keys
      originalUrl: originalUpload.url,
      originalKey: originalUpload.key,
      originalFormat: origExt.replace(/^\./, ""),
      originalSize,
      // Shared Metadata
      stem,
      resource_type: resourceType,
      format: optExt.replace(/^\./, "") || optContentType.split("/")[1] || "",
      folder: folders.optimized,
      originalFolder: folders.original,
      optimizedFolder: folders.optimized,
      compressedSize: optimizedUpload.bytes,
      bytes: optimizedUpload.bytes,
      savings,
      savingsPercentage,
      status,
      width,
      height,
    };
  } finally {
    if (tempOptimizedFile && fs.existsSync(tempOptimizedFile)) {
      try {
        fs.unlinkSync(tempOptimizedFile);
      } catch (cleanupErr) {
        console.error("Cleanup temp optimized file failed:", cleanupErr.message);
      }
    }
  }
};

/**
 * Delete an object from Cloudflare R2
 */
export const deleteFromR2 = async (keyOrUrl) => {
  const cleanKey = extractR2KeyFromUrl(keyOrUrl);
  if (!cleanKey) {
    console.warn("⚠️ [R2] Delete skipped: no key provided");
    return { success: false, message: "No key provided" };
  }

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET_NAME;

  try {
    console.log(`🗑️ [R2] Deleting object: ${cleanKey} from bucket ${bucket}`);
    const command = new DeleteObjectCommand({
      Bucket: bucket,
      Key: cleanKey,
    });
    const result = await client.send(command);
    console.log(`✅ [R2] Delete success: ${cleanKey}`);
    return {
      success: true,
      result,
    };
  } catch (err) {
    console.error(`❌ [R2] Delete failed for ${cleanKey}:`, err.message);
    return {
      success: false,
      message: err.message,
    };
  }
};

/**
 * Delete multiple deduplicated keys/URLs from R2 (e.g., original + optimized + thumbnail)
 */
export const deleteDualFromR2 = async (keysOrUrls = []) => {
  const uniqueKeys = [...new Set(
    keysOrUrls
      .filter(Boolean)
      .map(extractR2KeyFromUrl)
      .filter(Boolean)
  )];

  if (!uniqueKeys.length) {
    return { success: true, deletedCount: 0 };
  }

  const results = await Promise.all(uniqueKeys.map((k) => deleteFromR2(k)));
  return {
    success: results.every((r) => r.success),
    deletedCount: results.filter((r) => r.success).length,
    results,
  };
};

/**
 * Replace an existing file in R2 with a new one
 */
export const replaceInR2 = async (oldKey, newFileInput, options = {}) => {
  const uploadResult = await uploadToR2(newFileInput, options);
  if (oldKey && oldKey !== uploadResult.key) {
    try {
      await deleteFromR2(oldKey);
    } catch (delErr) {
      console.warn(`[R2] Warning: could not delete old file ${oldKey}:`, delErr.message);
    }
  }
  return uploadResult;
};

/**
 * Get readable object stream from R2 (e.g. for original-quality downloads)
 */
export const getObjectStream = async (keyOrUrl) => {
  const cleanKey = extractR2KeyFromUrl(keyOrUrl);
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET_NAME;
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: cleanKey,
  });
  const response = await client.send(command);
  return {
    stream: response.Body,
    contentType: response.ContentType,
    contentLength: response.ContentLength,
    lastModified: response.LastModified,
    metadata: response.Metadata,
  };
};

/**
 * Check if an object exists in R2
 */
export const objectExistsInR2 = async (keyOrUrl) => {
  try {
    const cleanKey = extractR2KeyFromUrl(keyOrUrl);
    if (!cleanKey) return false;
    const client = getR2Client();
    const bucket = process.env.R2_BUCKET_NAME;
    const command = new HeadObjectCommand({
      Bucket: bucket,
      Key: cleanKey,
    });
    await client.send(command);
    return true;
  } catch (err) {
    if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
      return false;
    }
    throw err;
  }
};

/**
 * List all objects in R2 under a given prefix
 */
export const listR2Objects = async (prefix = "") => {
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET_NAME;
  const objects = [];
  let continuationToken = null;

  do {
    const command = new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      ContinuationToken: continuationToken,
    });
    const response = await client.send(command);
    if (response.Contents) {
      objects.push(...response.Contents);
    }
    continuationToken = response.NextContinuationToken;
  } while (continuationToken);

  return objects;
};

export default {
  isR2Configured,
  getR2Client,
  getPublicUrl,
  extractR2KeyFromUrl,
  resolveMediaFolders,
  buildR2Key,
  uploadToR2,
  uploadDualMediaToR2,
  deleteFromR2,
  deleteDualFromR2,
  replaceInR2,
  getObjectStream,
  objectExistsInR2,
  listR2Objects,
};
