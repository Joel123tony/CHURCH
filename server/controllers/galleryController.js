import Gallery from "../models/Gallery.js";
import { isValidObjectId } from "mongoose";
import axios from "axios";
import path from "path";
import mime from "mime-types";
import { uploadToCloudinary } from "../utils/uploadToCloudinary.js";
import { deleteFromCloudinary } from "../utils/deleteFromCloudinary.js";
import {
  uploadToR2,
  deleteDualFromR2,
  extractR2KeyFromUrl,
  getObjectStream,
  isR2Configured,
} from "../services/r2Service.js";
import { extractVideoThumbnail } from "../utils/compressMedia.js";
import { getCached, setCached, clearCache } from "../utils/cache.js";
import fs from "fs";

const CACHE_KEY = "gallery_client";

const isR2HostedUrl = (url) => {
  if (!url || typeof url !== "string") return false;
  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  return Boolean(
    (publicBase && url.startsWith(publicBase)) ||
    url.includes(".r2.dev/") ||
    url.includes("r2.cloudflarestorage.com/")
  );
};

const cleanupGalleryAssetStorage = async (media) => {
  if (!media) return;

  const r2Targets = [];
  const legacyCloudinaryIds = [];

  if (media.originalKey) r2Targets.push(media.originalKey);
  if (media.optimizedKey) r2Targets.push(media.optimizedKey);
  if (media.thumbnailKey) r2Targets.push(media.thumbnailKey);

  if (media.originalUrl && isR2HostedUrl(media.originalUrl)) {
    r2Targets.push(media.originalUrl);
  }
  if (media.optimizedUrl && isR2HostedUrl(media.optimizedUrl)) {
    r2Targets.push(media.optimizedUrl);
  }
  if (media.url && isR2HostedUrl(media.url)) {
    r2Targets.push(media.url);
  }
  if (media.thumbnail && isR2HostedUrl(media.thumbnail)) {
    r2Targets.push(media.thumbnail);
  }

  if (media.public_id) {
    if (
      isR2HostedUrl(media.url) ||
      media.public_id.startsWith("original/") ||
      media.public_id.startsWith("optimized/") ||
      media.public_id.startsWith("mtc-padikuppam/")
    ) {
      r2Targets.push(media.public_id);
    } else {
      legacyCloudinaryIds.push(media.public_id);
    }
  }

  if (r2Targets.length && isR2Configured()) {
    await deleteDualFromR2(r2Targets);
  }

  for (const cid of legacyCloudinaryIds) {
    await deleteFromCloudinary(cid, media.mediaType);
  }
};

const uploadGalleryFileWithThumbnail = async (file) => {
  const isVideo = file.mimetype?.startsWith("video/");

  const result = await uploadToCloudinary(file.path, {
    folder: "gallery",
    originalName: file.originalname,
    contentType: file.mimetype,
    resource_type: isVideo ? "video" : "image",
    skipCompression: false,
  });

  let thumbnailUrl = null;
  let thumbnailKey = null;

  if (isVideo) {
    if (isR2Configured()) {
      const thumbPath = await extractVideoThumbnail(file.path);
      if (thumbPath) {
        try {
          const baseStem =
            result.stem ||
            path.basename(result.optimizedKey || result.public_id, path.extname(result.optimizedKey || result.public_id));
          const thumbKey = `optimized/gallery/${baseStem}_thumb.jpg`;
          const thumbUpload = await uploadToR2(thumbPath, {
            key: thumbKey,
            contentType: "image/jpeg",
            resource_type: "image",
            skipCompression: true,
          });
          thumbnailUrl = thumbUpload.url;
          thumbnailKey = thumbUpload.key;
        } catch (thumbErr) {
          console.warn("[GALLERY] Failed to upload video thumbnail to R2:", thumbErr.message);
        } finally {
          try {
            if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
          } catch { /* ignore */ }
        }
      }
    } else {
      thumbnailUrl = (result.optimized_url || result.url).replace(/\.[^/.]+$/, ".jpg");
    }
  }

  return {
    result,
    isVideo,
    thumbnailUrl,
    thumbnailKey,
  };
};

/* =========================
   UPLOAD MEDIA
========================= */
export const uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "File is required",
      });
    }

    console.log(`[GALLERY] Processing upload: ${req.file.originalname} (${req.file.size} bytes)`);

    const { result, isVideo, thumbnailUrl, thumbnailKey } = await uploadGalleryFileWithThumbnail(req.file);

    console.log(`[GALLERY] Upload complete -> Original: ${result.originalKey || result.originalUrl} | Optimized: ${result.optimizedKey || result.url}`);

    const media = await Gallery.create({
      title: req.body.title || "Untitled",
      eventDate: req.body.eventDate || null,
      mediaType: isVideo || result.resource_type === "video" ? "video" : "image",

      // Display URL uses the compressed/optimized version
      url: result.optimizedUrl || result.optimized_url || result.url,
      optimizedUrl: result.optimizedUrl || result.optimized_url || result.url,
      optimizedKey: result.optimizedKey || result.public_id || null,
      public_id: result.optimizedKey || result.public_id,

      // Original URL & Key preserve the untouched full-quality file
      originalUrl: result.originalUrl || result.url,
      originalKey: result.originalKey || null,
      originalName: req.file.originalname || null,
      originalFormat: result.originalFormat || path.extname(req.file.originalname || "").replace(/^\./, "").toLowerCase() || null,
      originalSize: result.originalSize || req.file.size || null,
      isOriginalPreserved: Boolean(result.originalKey && result.originalUrl && result.originalKey !== result.optimizedKey),

      format: result.format || null,
      clientPriority: null,
      thumbnail: thumbnailUrl,
      thumbnailKey,
      folder: result.folder || "optimized/gallery",
      size: result.compressedSize || req.file.size || result.bytes || null,
      duration: result.duration || null,
      dimensions: result.width && result.height ? { width: result.width, height: result.height } : null,
    });

    clearCache(CACHE_KEY);
    clearCache("home_page_aggregate");

    return res.status(201).json({
      success: true,
      data: media,
      originalSize: result.originalSize,
      compressedSize: result.compressedSize,
      savings: result.savings,
      savingsPercentage: result.savingsPercentage,
      status: result.status,
    });
  } catch (err) {
    console.error("[GALLERY] Upload error:", err.message);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to upload gallery media",
    });
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (cleanupErr) {
        console.error("Failed to cleanup temp file:", cleanupErr);
      }
    }
  }
};

/* =========================
   ADMIN LIST
========================= */
export const getAllMedia = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;
    const skip = (page - 1) * limit;

    const media = await Gallery.find()
      .select("_id title eventDate mediaType url optimizedUrl optimizedKey originalUrl originalKey originalName originalFormat originalSize isOriginalPreserved format thumbnail thumbnailKey public_id clientPriority folder size duration dimensions createdAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const totalCount = await Gallery.countDocuments();

    return res.json({
      success: true,
      data: media,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      currentPage: page,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* =========================
   CLIENT GALLERY (USES OPTIMIZED FILES)
========================= */
export const getClientMedia = async (req, res) => {
  try {
    const cachedData = getCached(CACHE_KEY);
    if (cachedData) {
      return res.json({ success: true, data: cachedData });
    }

    const media = await Gallery.find({
      clientPriority: {
        $ne: null,
      },
    })
      .select("url optimizedUrl originalUrl originalName format thumbnail title mediaType category eventDate createdAt clientPriority isOriginalPreserved")
      .sort({
        clientPriority: 1,
      })
      .limit(4)
      .lean();

    setCached(CACHE_KEY, media, 60);

    return res.json({
      success: true,
      data: media,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* =========================
   UPDATE / REPLACE MEDIA
========================= */
export const updateMedia = async (req, res) => {
  try {
    const existing = await Gallery.findById(req.params.id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    const updatePayload = {};
    if (req.body.title !== undefined) {
      updatePayload.title = req.body.title;
    }
    if (req.body.eventDate !== undefined) {
      updatePayload.eventDate = req.body.eventDate || null;
    }

    // If a new replacement file was uploaded, upload new original + optimized and delete old R2/Cloudinary files
    if (req.file) {
      const { result, isVideo, thumbnailUrl, thumbnailKey } = await uploadGalleryFileWithThumbnail(req.file);

      await cleanupGalleryAssetStorage(existing);

      updatePayload.mediaType = isVideo || result.resource_type === "video" ? "video" : "image";
      updatePayload.url = result.optimizedUrl || result.optimized_url || result.url;
      updatePayload.optimizedUrl = result.optimizedUrl || result.optimized_url || result.url;
      updatePayload.optimizedKey = result.optimizedKey || result.public_id || null;
      updatePayload.public_id = result.optimizedKey || result.public_id;
      updatePayload.originalUrl = result.originalUrl || result.url;
      updatePayload.originalKey = result.originalKey || null;
      updatePayload.originalName = req.file.originalname || existing.originalName;
      updatePayload.originalFormat =
        result.originalFormat || path.extname(req.file.originalname || "").replace(/^\./, "").toLowerCase() || null;
      updatePayload.originalSize = result.originalSize || req.file.size || null;
      updatePayload.isOriginalPreserved = Boolean(
        result.originalKey && result.originalUrl && result.originalKey !== result.optimizedKey
      );
      updatePayload.format = result.format || null;
      updatePayload.thumbnail = thumbnailUrl;
      updatePayload.thumbnailKey = thumbnailKey;
      updatePayload.folder = result.folder || "optimized/gallery";
      updatePayload.size = result.compressedSize || req.file.size || result.bytes || null;
      updatePayload.duration = result.duration || null;
      updatePayload.dimensions =
        result.width && result.height ? { width: result.width, height: result.height } : null;
    }

    const media = await Gallery.findByIdAndUpdate(req.params.id, updatePayload, {
      returnDocument: "after",
    });

    clearCache(CACHE_KEY);
    clearCache("home_page_aggregate");

    return res.json({
      success: true,
      data: media,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (cleanupErr) {
        console.error("Failed to cleanup temp file:", cleanupErr);
      }
    }
  }
};

/* =========================
   DELETE MEDIA
========================= */
export const deleteMedia = async (req, res) => {
  try {
    const media = await Gallery.findById(req.params.id);

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    await cleanupGalleryAssetStorage(media);
    await media.deleteOne();

    clearCache(CACHE_KEY);
    clearCache("home_page_aggregate");

    return res.json({
      success: true,
      message: "Deleted successfully",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* =========================
   BULK DELETE MEDIA
========================= */
export const bulkDeleteMedia = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids)
      ? [...new Set(req.body.ids.filter(Boolean))]
      : [];

    const validIds = ids.filter((id) => isValidObjectId(id));

    if (!validIds.length) {
      return res.status(400).json({
        success: false,
        message: "At least one valid media id is required",
      });
    }

    const mediaList = await Gallery.find({
      _id: { $in: validIds },
    });

    if (!mediaList.length) {
      return res.status(404).json({
        success: false,
        message: "No matching media found",
      });
    }

    await Promise.all(mediaList.map((media) => cleanupGalleryAssetStorage(media)));

    await Gallery.deleteMany({
      _id: { $in: mediaList.map((item) => item._id) },
    });

    clearCache(CACHE_KEY);
    clearCache("home_page_aggregate");

    return res.json({
      success: true,
      message: "Selected media deleted successfully",
      data: {
        requestedCount: validIds.length,
        deletedCount: mediaList.length,
      },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* =========================
   TOGGLE HOMEPAGE GALLERY
========================= */
export const toggleClientGallery = async (req, res) => {
  try {
    const media = await Gallery.findById(req.params.id);

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    /* REMOVE FROM GALLERY */
    if (media.clientPriority !== null) {
      media.clientPriority = null;

      await media.save();
      clearCache(CACHE_KEY);
      clearCache("home_page_aggregate");

      return res.json({
        success: true,
        data: media,
      });
    }

    /* CURRENT ITEMS */
    const selected = await Gallery.find({
      clientPriority: {
        $ne: null,
      },
    });

    if (selected.length >= 4) {
      return res.status(400).json({
        success: false,
        message: "Only 4 media items can be shown on homepage",
      });
    }

    /* FIND AVAILABLE SLOT */
    const usedSlots = selected
      .map((item) => item.clientPriority)
      .filter(Boolean);

    let slot = 1;

    while (usedSlots.includes(slot)) {
      slot++;
    }

    media.clientPriority = slot;

    await media.save();
    clearCache(CACHE_KEY);
    clearCache("home_page_aggregate");

    return res.json({
      success: true,
      data: media,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* ==========================================================
   DOWNLOAD ORIGINAL QUALITY MEDIA
   Streams the 100% untouched original file from Cloudflare R2
   (or legacy source) with Content-Disposition: attachment
========================================================== */
export const downloadMedia = async (req, res) => {
  try {
    const { id } = req.params;
    let media = null;

    if (isValidObjectId(id)) {
      media = await Gallery.findById(id).lean();
    }

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    // Determine target original URL or R2 object key
    const rawUrl = media.originalUrl || media.url;
    const originalR2Key =
      media.originalKey ||
      (rawUrl && isR2HostedUrl(rawUrl) ? extractR2KeyFromUrl(rawUrl) : null);

    if (!originalR2Key && !rawUrl) {
      return res.status(404).json({
        success: false,
        message: "Media source not available",
      });
    }

    // Determine clean original filename & extension
    let extension = "";
    if (media.originalName && path.extname(media.originalName)) {
      extension = path.extname(media.originalName).toLowerCase();
    } else if (media.originalFormat) {
      extension = `.${media.originalFormat.toLowerCase().replace(/^\./, "")}`;
    } else if (originalR2Key && path.extname(originalR2Key)) {
      extension = path.extname(originalR2Key).toLowerCase();
    } else if (media.format) {
      extension = `.${media.format.toLowerCase().replace(/^\./, "")}`;
    } else if (rawUrl) {
      const match = rawUrl.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
      extension = match ? `.${match[1].toLowerCase()}` : (media.mediaType === "video" ? ".mp4" : ".jpg");
    }

    let baseName =
      media.originalName
        ? media.originalName.replace(/\.[^/.]+$/, "")
        : (media.title && media.title !== "Untitled" ? media.title.trim() : "Church_Media");

    if (media.title && media.title !== "Untitled" && !media.originalName) {
      baseName = media.title.trim();
    }

    baseName = baseName.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_-]/g, "") || "Church_Media";
    const downloadFilename = `${baseName}${extension}`;

    // 1. Direct S3-compatible stream from Cloudflare R2 original/ key (keeps credentials server-side)
    if (originalR2Key && isR2Configured()) {
      console.log(`[GALLERY DOWNLOAD] Streaming original R2 object: ${originalR2Key} -> "${downloadFilename}"`);
      const obj = await getObjectStream(originalR2Key);
      const contentType =
        obj.contentType ||
        mime.lookup(downloadFilename) ||
        (media.mediaType === "video" ? "video/mp4" : "image/jpeg");

      res.setHeader("Content-Disposition", `attachment; filename="${downloadFilename}"`);
      res.setHeader("Content-Type", contentType);
      if (obj.contentLength !== undefined) {
        res.setHeader("Content-Length", obj.contentLength);
      }
      res.setHeader("Cache-Control", "public, max-age=86400");

      obj.stream.pipe(res);
      obj.stream.on("error", (streamErr) => {
        console.error("[GALLERY DOWNLOAD] R2 stream error:", streamErr.message);
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: "Download stream failed" });
        }
      });
      return;
    }

    // 2. Fallback: stream from URL (e.g. legacy Cloudinary records)
    let originalAssetUrl = rawUrl;
    if (originalAssetUrl.includes("res.cloudinary.com") && originalAssetUrl.includes("/upload/")) {
      const [prefix, rest] = originalAssetUrl.split("/upload/");
      const versionMatch = rest.match(/(?:.*\/)?(v\d+\/.*)$/);
      const cleanPath = versionMatch ? versionMatch[1] : rest.replace(/^[^/]+\//, "");
      originalAssetUrl = `${prefix}/upload/${cleanPath}`;
    }

    console.log(`[GALLERY DOWNLOAD] Streaming legacy asset: "${downloadFilename}" from ${originalAssetUrl}`);

    const response = await axios({
      method: "get",
      url: originalAssetUrl,
      responseType: "stream",
      timeout: 120000,
    });

    const contentType =
      response.headers["content-type"] ||
      mime.lookup(downloadFilename) ||
      (media.mediaType === "video" ? "video/mp4" : "image/jpeg");
    const contentLength = response.headers["content-length"];

    res.setHeader("Content-Disposition", `attachment; filename="${downloadFilename}"`);
    res.setHeader("Content-Type", contentType);
    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }
    res.setHeader("Cache-Control", "public, max-age=86400");

    response.data.pipe(res);

    response.data.on("error", (streamErr) => {
      console.error("[GALLERY DOWNLOAD] Stream error:", streamErr.message);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: "Download stream failed" });
      }
    });
  } catch (err) {
    console.error("[GALLERY DOWNLOAD] Error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Failed to download media",
    });
  }
};
