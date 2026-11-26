import Gallery from "../models/Gallery.js";
import { isValidObjectId } from "mongoose";
import axios from "axios";
import { uploadToCloudinary } from "../utils/uploadToCloudinary.js";
import { deleteFromCloudinary } from "../utils/deleteFromCloudinary.js";
import { getCached, setCached, clearCache } from "../utils/cache.js";
import fs from "fs";

const CACHE_KEY = "gallery_client";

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

    const isVideo = req.file.mimetype?.startsWith("video/");
    const targetFolder = isVideo
      ? "mtc-padikuppam/gallery/videos"
      : "mtc-padikuppam/gallery/images";

    console.log(`[GALLERY] Uploading original media ${req.file.originalname} (${req.file.size} bytes) -> ${targetFolder}`);

    // Upload pristine original media directly to Cloudinary without lossy downscaling or re-encoding
    const result = await uploadToCloudinary(req.file.path, {
      folder: targetFolder,
      resource_type: isVideo ? "video" : "image",
      skipCompression: true,
    });

    console.log(`[GALLERY] Cloudinary upload successful: ${result.url}`);
    
    const media = await Gallery.create({
      title: req.body.title || "Untitled",
      eventDate: req.body.eventDate || null,
      mediaType: result.resource_type === "video" ? "video" : "image",
      
      url: result.optimized_url || result.url,
      originalUrl: result.originalUrl || result.url,
      originalName: req.file.originalname || null,
      format: result.format || null,
      public_id: result.public_id,
      clientPriority: null,
      thumbnail: result.resource_type === "video" ? (result.optimized_url || result.url).replace(/\.[^/.]+$/, ".jpg") : null,
      folder: result.folder || null,
      size: req.file.size || result.bytes || null,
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
      status: result.status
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
      .select('_id title eventDate mediaType url originalUrl originalName format thumbnail public_id clientPriority folder size duration dimensions createdAt')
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
      currentPage: page
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* =========================
   CLIENT GALLERY
========================= */
export const getClientMedia = async (
  req,
  res
) => {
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
      .select("url originalUrl originalName format thumbnail title mediaType category eventDate createdAt clientPriority")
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
   UPDATE MEDIA
========================= */
export const updateMedia = async (
  req,
  res
) => {
  try {
    const media =
      await Gallery.findByIdAndUpdate(
        req.params.id,
        {
          title: req.body.title,
          eventDate:
            req.body.eventDate || null,
        },
        {
          returnDocument: 'after',
        }
      );

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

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

/* =========================
   DELETE MEDIA
========================= */
export const deleteMedia = async (
  req,
  res
) => {
  try {
    const media =
      await Gallery.findById(
        req.params.id
      );

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    await deleteFromCloudinary(
      media.public_id,
      media.mediaType
    );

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
export const bulkDeleteMedia = async (
  req,
  res
) => {
  try {
    const ids = Array.isArray(req.body?.ids)
      ? [...new Set(req.body.ids.filter(Boolean))]
      : [];

    const validIds = ids.filter((id) =>
      isValidObjectId(id)
    );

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

    await Promise.all(
      mediaList.map((media) =>
        deleteFromCloudinary(
          media.public_id,
          media.mediaType
        )
      )
    );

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
export const toggleClientGallery =
  async (req, res) => {
    try {
      const media =
        await Gallery.findById(
          req.params.id
        );

      if (!media) {
        return res.status(404).json({
          success: false,
          message: "Media not found",
        });
      }

      /* REMOVE FROM GALLERY */
      if (
        media.clientPriority !== null
      ) {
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
      const selected =
        await Gallery.find({
          clientPriority: {
            $ne: null,
          },
        });

      if (selected.length >= 4) {
        return res.status(400).json({
          success: false,
          message:
            "Only 4 media items can be shown on homepage",
        });
      }

      /* FIND AVAILABLE SLOT */
      const usedSlots = selected
        .map(
          (item) =>
            item.clientPriority
        )
        .filter(Boolean);

      let slot = 1;

      while (
        usedSlots.includes(slot)
      ) {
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
   Guarantees uncompressed, full-resolution, original quality
   streams directly with proper Content-Disposition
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

    // Determine target URL for original media
    let rawUrl = media.originalUrl || media.url;
    if (!rawUrl) {
      return res.status(404).json({
        success: false,
        message: "Media URL not available",
      });
    }

    // Robustly strip any and all Cloudinary display/lossy transformations
    let originalAssetUrl = rawUrl;
    if (originalAssetUrl.includes("res.cloudinary.com") && originalAssetUrl.includes("/upload/")) {
      const [prefix, rest] = originalAssetUrl.split("/upload/");
      const versionMatch = rest.match(/(?:.*\/)?(v\d+\/.*)$/);
      const cleanPath = versionMatch ? versionMatch[1] : rest.replace(/^[^/]+\//, "");
      originalAssetUrl = `${prefix}/upload/${cleanPath}`;
    }

    // Determine clean filename and extension
    let extension = "";
    if (media.format) {
      extension = `.${media.format.toLowerCase()}`;
    } else {
      const match = originalAssetUrl.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
      if (match) {
        extension = `.${match[1].toLowerCase()}`;
      } else {
        extension = media.mediaType === "video" ? ".mp4" : ".jpg";
      }
    }

    let baseName = (media.title && media.title !== "Untitled")
      ? media.title.trim()
      : (media.originalName ? media.originalName.replace(/\.[^/.]+$/, "") : "Church_Media");

    baseName = baseName.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_-]/g, "") || "Church_Media";
    const downloadFilename = `${baseName}${extension}`;

    console.log(`[GALLERY DOWNLOAD] Streaming original asset: "${downloadFilename}" from ${originalAssetUrl}`);

    // Stream the original file from Cloudinary directly to the client response
    const response = await axios({
      method: "get",
      url: originalAssetUrl,
      responseType: "stream",
      timeout: 120000,
    });

    const contentType = response.headers["content-type"] ||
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
    try {
      const media = await Gallery.findById(req.params.id).lean();
      if (media && (media.originalUrl || media.url)) {
        let fallbackUrl = media.originalUrl || media.url;
        let baseName = (media.title || "Media").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_-]/g, "");
        if (fallbackUrl.includes("res.cloudinary.com") && fallbackUrl.includes("/upload/")) {
          const [prefix, rest] = fallbackUrl.split("/upload/");
          const versionMatch = rest.match(/(?:.*\/)?(v\d+\/.*)$/);
          const cleanPath = versionMatch ? versionMatch[1] : rest;
          fallbackUrl = `${prefix}/upload/fl_attachment:${baseName}/${cleanPath}`;
        }
        return res.redirect(fallbackUrl);
      }
    } catch {
      /* ignore */
    }
    return res.status(500).json({
      success: false,
      message: "Failed to download media",
    });
  }
};
