import cloudinary from "../config/cloudinary.js";
import Gallery from "../models/Gallery.js";
import { uploadToR2, isR2Configured } from "../services/r2Service.js";

export const uploadImage = async (req, res) => {
  try {
    console.log("📦 FILE RECEIVED:", req.file);

    if (!req.file || (!req.file.buffer && !req.file.path)) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded or invalid buffer/path",
      });
    }

    let result;
    const isVideo = req.file.mimetype?.startsWith("video/");
    const targetFolder = req.body.folder || (isVideo ? "mtc-padikuppam/gallery/videos" : "mtc-padikuppam/gallery/images");

    if (isR2Configured()) {
      console.log(`[UPLOAD] Storing directly to Cloudflare R2: ${req.file.originalname}`);
      const fileData = req.file.buffer || req.file.path;
      result = await uploadToR2(fileData, {
        folder: targetFolder,
        filename: req.file.originalname,
        contentType: req.file.mimetype,
        resource_type: isVideo ? "video" : "image",
      });
    } else {
      // Fallback to Cloudinary if R2 is not yet configured
      result = await new Promise((resolve, reject) => {
        if (req.file.buffer) {
          const stream = cloudinary.uploader.upload_stream(
            {
              folder: targetFolder,
              resource_type: "auto",
            },
            (error, result) => {
              if (error) return reject(error);
              resolve(result);
            }
          );
          stream.end(req.file.buffer);
        } else {
          cloudinary.uploader.upload(
            req.file.path,
            {
              folder: targetFolder,
              resource_type: "auto",
            },
            (error, result) => {
              if (error) return reject(error);
              resolve(result);
            }
          );
        }
      });
    }

    if (!result) {
      return res.status(500).json({
        success: false,
        message: "Storage provider returned empty response",
      });
    }

    const secureUrl = result.secure_url || result.url;
    const publicId = result.public_id || result.key;
    const mediaType = (result.resource_type === "video" || isVideo) ? "video" : "image";

    // SAVE TO DATABASE
    const media = await Gallery.create({
      title: req.body.title || "Untitled",
      url: secureUrl,
      originalUrl: secureUrl,
      public_id: publicId,
      mediaType,
      showInClient: false,
      folder: targetFolder,
      originalName: req.file.originalname,
    });

    return res.status(201).json({
      success: true,
      data: media,
    });

  } catch (err) {
    console.error("❌ UPLOAD ERROR:", err);

    return res.status(500).json({
      success: false,
      message: err.message || "Upload failed",
    });
  }
};
