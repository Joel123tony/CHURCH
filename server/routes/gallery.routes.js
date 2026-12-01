import express from "express";
import upload from "../middleware/upload.js";

import {
  uploadMedia,
  getAllMedia,
  getClientMedia,
  updateMedia,
  deleteMedia,
  bulkDeleteMedia,
  toggleClientGallery,
  downloadMedia,
} from "../controllers/galleryController.js";

const router = express.Router();

/* =========================
   ROBUST UPLOAD MIDDLEWARE
   Supports both "file" and "image" fields with error handling
========================= */
const handleGalleryUpload = (req, res, next) => {
  const multerUpload = upload.fields([
    { name: "file", maxCount: 1 },
    { name: "image", maxCount: 1 },
  ]);

  multerUpload(req, res, (err) => {
    if (err) {
      console.error("[GALLERY] Multer upload error:", err.message);
      return res.status(400).json({
        success: false,
        message: err.message || "File upload error",
      });
    }

    // Normalize req.file from fields
    if (!req.file) {
      if (req.files?.file?.[0]) {
        req.file = req.files.file[0];
      } else if (req.files?.image?.[0]) {
        req.file = req.files.image[0];
      }
    }

    next();
  });
};

/* =========================
   TOGGLE HOMEPAGE GALLERY
========================= */
router.patch(
  "/toggle-client/:id",
  toggleClientGallery
);

/* =========================
   CREATE MEDIA
========================= */
router.post(
  "/",
  handleGalleryUpload,
  uploadMedia
);

/* =========================
   ADMIN GALLERY
========================= */
router.get(
  "/",
  getAllMedia
);

/* =========================
   CLIENT HOMEPAGE GALLERY
========================= */
router.get(
  "/client",
  getClientMedia
);

/* =========================
   DOWNLOAD ORIGINAL MEDIA
========================= */
router.get(
  "/:id/download",
  downloadMedia
);

const handleOptionalGalleryUpload = (req, res, next) => {
  if (req.is("multipart/form-data")) {
    return handleGalleryUpload(req, res, next);
  }
  return next();
};

/* =========================
   UPDATE MEDIA
========================= */
router.put(
  "/:id",
  handleOptionalGalleryUpload,
  updateMedia
);

/* =========================
   DELETE MEDIA
========================= */
router.delete(
  "/bulk",
  bulkDeleteMedia
);

router.delete(
  "/:id",
  deleteMedia
);

export default router;
