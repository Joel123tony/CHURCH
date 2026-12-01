import Book from "../models/Book.js";
import { uploadToCloudinary } from "../utils/uploadToCloudinary.js";
import { deleteFromCloudinary } from "../utils/deleteFromCloudinary.js";
import { deleteDualFromR2, isR2Configured } from "../services/r2Service.js";
import { getCached, setCached, clearCache } from "../utils/cache.js";
import { compressImage, compressPdf } from "../utils/compressMedia.js";
import fs from "fs";

const CACHE_KEY = "books_all";

const cleanupBookStorageTargets = async (book, type = "all") => {
  if (!book) return;
  const r2Keys = [];

  if (type === "all" || type === "pdf") {
    if (book.pdfOriginalKey) r2Keys.push(book.pdfOriginalKey);
    if (book.pdfOptimizedKey) r2Keys.push(book.pdfOptimizedKey);
    if (book.pdf_public_id) {
      if (isR2Configured() && (book.pdf_public_id.includes("/") || book.pdfUrl?.includes(".r2."))) {
        r2Keys.push(book.pdf_public_id);
      } else {
        const rType = book.pdfUrl && book.pdfUrl.includes("/raw/") ? "raw" : "image";
        await deleteFromCloudinary(book.pdf_public_id, rType);
      }
    }
  }

  if (type === "all" || type === "cover") {
    if (book.coverOriginalKey) r2Keys.push(book.coverOriginalKey);
    if (book.coverOptimizedKey) r2Keys.push(book.coverOptimizedKey);
    if (book.cover_public_id) {
      if (isR2Configured() && (book.cover_public_id.includes("/") || book.coverImageUrl?.includes(".r2."))) {
        r2Keys.push(book.cover_public_id);
      } else {
        await deleteFromCloudinary(book.cover_public_id);
      }
    }
  }

  if (r2Keys.length && isR2Configured()) {
    await deleteDualFromR2(r2Keys);
  }
};

/* =========================
  CREATE BOOK
========================= */
export const createBook = async (req, res) => {
  let optimizedPdfPath = null;
  let optimizedCoverPath = null;

  try {
    console.log("=== CREATE BOOK TRACE START ===");
    console.log("Req Body:", JSON.stringify({ ...req.body, pdfFile: undefined }));
    console.log("Req Files:", req.files ? Object.keys(req.files) : "none");

    if (!req.files || !req.files.pdfFile || !req.files.pdfFile[0]) {
      console.log("Error: PDF file is missing");
      return res.status(400).json({
        success: false,
        message: "PDF file is required",
      });
    }

    if (!req.files.coverImage && !req.body.coverImageUrl) {
      console.log("Error: Cover image is missing");
      return res.status(400).json({
        success: false,
        message: "Cover image is required",
      });
    }

    const { title, date, author, category } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: "Title is required",
      });
    }

    const pdfOriginalName = req.files.pdfFile[0].originalname || "book.pdf";
    const safePdfName = pdfOriginalName
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .replace(/\.pdf$/i, "");

    let pdfUploadPath = req.files.pdfFile[0].path;
    if (!isR2Configured()) {
      try {
        const pdfCompResult = await compressPdf(pdfUploadPath);
        if (pdfCompResult.isCompressed) {
          optimizedPdfPath = pdfCompResult.filePath;
          pdfUploadPath = optimizedPdfPath;
        }
      } catch (compErr) {
        console.error("PDF compression failed, using original:", compErr);
      }
    }

    console.log("Uploading PDF to storage...");
    let pdfUpload;
    try {
      pdfUpload = await uploadToCloudinary(pdfUploadPath, {
        folder: "books",
        originalName: pdfOriginalName,
        contentType: "application/pdf",
        resource_type: "raw",
        public_id: `${safePdfName}_${Date.now()}.pdf`,
      });
      console.log("PDF Upload Success:", pdfUpload.optimizedUrl || pdfUpload.url);
    } catch (uploadErr) {
      console.error("PDF Upload Failed:", uploadErr);
      return res.status(500).json({
        success: false,
        message: "Failed to upload PDF: " + uploadErr.message,
      });
    }

    let coverUrl = req.body.coverImageUrl;
    let coverPublicId = req.body.cover_public_id || null;
    let coverOriginalUrl = req.body.coverOriginalUrl || null;
    let coverOriginalKey = req.body.coverOriginalKey || null;
    let coverOptimizedUrl = req.body.coverOptimizedUrl || coverUrl || null;
    let coverOptimizedKey = req.body.coverOptimizedKey || coverPublicId || null;

    if (req.files.coverImage && req.files.coverImage[0]) {
      let coverUploadPath = req.files.coverImage[0].path;
      if (!isR2Configured()) {
        try {
          const coverCompResult = await compressImage(coverUploadPath);
          if (coverCompResult.isCompressed) {
            optimizedCoverPath = coverCompResult.filePath;
            coverUploadPath = optimizedCoverPath;
          }
        } catch (compErr) {
          console.error("Cover compression failed, using original:", compErr);
        }
      }

      console.log("Uploading Cover to storage...");
      try {
        const coverUpload = await uploadToCloudinary(coverUploadPath, {
          folder: "books",
          originalName: req.files.coverImage[0].originalname,
          contentType: req.files.coverImage[0].mimetype,
          resource_type: "image",
        });
        coverUrl = coverUpload.optimizedUrl || coverUpload.url || coverUpload.optimized_url;
        coverPublicId = coverUpload.public_id;
        coverOriginalUrl = coverUpload.originalUrl || coverUrl;
        coverOriginalKey = coverUpload.originalKey || null;
        coverOptimizedUrl = coverUrl;
        coverOptimizedKey = coverUpload.optimizedKey || coverPublicId;
        console.log("Cover Upload Success:", coverUrl);
      } catch (uploadErr) {
        console.error("Cover Upload Failed:", uploadErr);
        return res.status(500).json({
          success: false,
          message: "Failed to upload cover: " + uploadErr.message,
        });
      }
    }

    const finalPdfUrl = pdfUpload.optimizedUrl || pdfUpload.url || pdfUpload.optimized_url;

    console.log("Saving Book to MongoDB...");
    let book;
    try {
      book = await Book.create({
        title,
        date: date || "",
        author: author || "",
        category: category || "Pamphlet",
        pdfUrl: finalPdfUrl,
        pdf_public_id: pdfUpload.public_id,
        pdfOriginalUrl: pdfUpload.originalUrl || finalPdfUrl,
        pdfOriginalKey: pdfUpload.originalKey || null,
        pdfOptimizedUrl: finalPdfUrl,
        pdfOptimizedKey: pdfUpload.optimizedKey || pdfUpload.public_id,
        coverImageUrl: coverUrl,
        cover_public_id: coverPublicId,
        coverOriginalUrl,
        coverOriginalKey,
        coverOptimizedUrl,
        coverOptimizedKey,
      });
      console.log("MongoDB Save Success:", book._id);
    } catch (dbErr) {
      console.error("MongoDB Save Failed:", dbErr);
      return res.status(400).json({
        success: false,
        message: "Database Error: " + (dbErr.message || "Failed to save book"),
      });
    }

    clearCache(CACHE_KEY);

    console.log("=== CREATE BOOK TRACE END ===");
    return res.status(201).json({
      success: true,
      book,
    });
  } catch (err) {
    console.error("CREATE BOOK ERROR:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to create book",
    });
  } finally {
    if (req.files?.pdfFile?.[0]?.path && fs.existsSync(req.files.pdfFile[0].path)) {
      try { fs.unlinkSync(req.files.pdfFile[0].path); } catch (e) { console.error(e); }
    }
    if (req.files?.coverImage?.[0]?.path && fs.existsSync(req.files.coverImage[0].path)) {
      try { fs.unlinkSync(req.files.coverImage[0].path); } catch (e) { console.error(e); }
    }
    if (optimizedPdfPath && fs.existsSync(optimizedPdfPath)) {
      try { fs.unlinkSync(optimizedPdfPath); } catch (e) { console.error(e); }
    }
    if (optimizedCoverPath && fs.existsSync(optimizedCoverPath)) {
      try { fs.unlinkSync(optimizedCoverPath); } catch (e) { console.error(e); }
    }
  }
};

/* =========================
  GET ALL BOOKS
========================= */
export const getBooks = async (req, res) => {
  try {
    const cachedData = getCached(CACHE_KEY);
    if (cachedData) {
      return res.json({ success: true, books: cachedData });
    }

    const books = await Book.find().sort({ createdAt: -1 }).lean();

    setCached(CACHE_KEY, books, 60);

    return res.json({
      success: true,
      books,
    });
  } catch (err) {
    console.error("GET BOOKS ERROR:", err);
    return res.status(500).json({
      success: false,
      books: [],
      message: err.message,
    });
  }
};

/* =========================
  UPDATE BOOK
========================= */
export const updateBook = async (req, res) => {
  let optimizedPdfPath = null;
  let optimizedCoverPath = null;

  try {
    const book = await Book.findById(req.params.id);

    if (!book) {
      return res.status(404).json({
        success: false,
        message: "Book not found",
      });
    }

    const { title, date, author, category } = req.body;
    const updatePayload = {};
    if (title !== undefined) updatePayload.title = title;
    if (date !== undefined) updatePayload.date = date;
    if (author !== undefined) updatePayload.author = author;
    if (category !== undefined) updatePayload.category = category;

    if (req.files) {
      // Update PDF if provided
      if (req.files.pdfFile && req.files.pdfFile[0]) {
        await cleanupBookStorageTargets(book, "pdf");

        const pdfOriginalName = req.files.pdfFile[0].originalname || "book.pdf";
        const safePdfName = pdfOriginalName
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .replace(/\.pdf$/i, "");

        let pdfUploadPath = req.files.pdfFile[0].path;
        if (!isR2Configured()) {
          try {
            const pdfCompResult = await compressPdf(pdfUploadPath);
            if (pdfCompResult.isCompressed) {
              optimizedPdfPath = pdfCompResult.filePath;
              pdfUploadPath = optimizedPdfPath;
            }
          } catch (compErr) {
            console.error("PDF compression failed, using original:", compErr);
          }
        }

        const pdfUpload = await uploadToCloudinary(pdfUploadPath, {
          folder: "books",
          originalName: pdfOriginalName,
          contentType: "application/pdf",
          resource_type: "raw",
          public_id: `${safePdfName}_${Date.now()}.pdf`,
        });

        updatePayload.pdfUrl = pdfUpload.optimizedUrl || pdfUpload.url || pdfUpload.optimized_url;
        updatePayload.pdf_public_id = pdfUpload.public_id;
        updatePayload.pdfOriginalUrl = pdfUpload.originalUrl || updatePayload.pdfUrl;
        updatePayload.pdfOriginalKey = pdfUpload.originalKey || null;
        updatePayload.pdfOptimizedUrl = updatePayload.pdfUrl;
        updatePayload.pdfOptimizedKey = pdfUpload.optimizedKey || pdfUpload.public_id;
      }

      // Update Cover Image if provided
      if (req.files.coverImage && req.files.coverImage[0]) {
        await cleanupBookStorageTargets(book, "cover");

        let coverUploadPath = req.files.coverImage[0].path;
        if (!isR2Configured()) {
          try {
            const coverCompResult = await compressImage(coverUploadPath);
            if (coverCompResult.isCompressed) {
              optimizedCoverPath = coverCompResult.filePath;
              coverUploadPath = optimizedCoverPath;
            }
          } catch (compErr) {
            console.error("Cover compression failed, using original:", compErr);
          }
        }

        const coverUpload = await uploadToCloudinary(coverUploadPath, {
          folder: "books",
          originalName: req.files.coverImage[0].originalname,
          contentType: req.files.coverImage[0].mimetype,
          resource_type: "image",
        });

        updatePayload.coverImageUrl = coverUpload.optimizedUrl || coverUpload.url || coverUpload.optimized_url;
        updatePayload.cover_public_id = coverUpload.public_id;
        updatePayload.coverOriginalUrl = coverUpload.originalUrl || updatePayload.coverImageUrl;
        updatePayload.coverOriginalKey = coverUpload.originalKey || null;
        updatePayload.coverOptimizedUrl = updatePayload.coverImageUrl;
        updatePayload.coverOptimizedKey = coverUpload.optimizedKey || coverUpload.public_id;
      }
    }

    if (req.body.coverImageUrl) {
      if (
        req.body.cover_public_id &&
        req.body.cover_public_id !== book.cover_public_id
      ) {
        await cleanupBookStorageTargets(book, "cover");
      }
      updatePayload.coverImageUrl = req.body.coverImageUrl;
      if (req.body.cover_public_id) updatePayload.cover_public_id = req.body.cover_public_id;
      if (req.body.coverOriginalUrl) updatePayload.coverOriginalUrl = req.body.coverOriginalUrl;
      if (req.body.coverOriginalKey) updatePayload.coverOriginalKey = req.body.coverOriginalKey;
      if (req.body.coverOptimizedUrl) updatePayload.coverOptimizedUrl = req.body.coverOptimizedUrl;
      if (req.body.coverOptimizedKey) updatePayload.coverOptimizedKey = req.body.coverOptimizedKey;
    }

    const updated = await Book.findByIdAndUpdate(req.params.id, updatePayload, {
      returnDocument: "after",
      runValidators: true,
      lean: true,
    });

    clearCache(CACHE_KEY);

    return res.json({
      success: true,
      book: updated,
    });
  } catch (err) {
    console.error("UPDATE BOOK ERROR:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update book",
    });
  } finally {
    if (req.files?.pdfFile?.[0]?.path && fs.existsSync(req.files.pdfFile[0].path)) {
      try { fs.unlinkSync(req.files.pdfFile[0].path); } catch (e) { console.error(e); }
    }
    if (req.files?.coverImage?.[0]?.path && fs.existsSync(req.files.coverImage[0].path)) {
      try { fs.unlinkSync(req.files.coverImage[0].path); } catch (e) { console.error(e); }
    }
    if (optimizedPdfPath && fs.existsSync(optimizedPdfPath)) {
      try { fs.unlinkSync(optimizedPdfPath); } catch (e) { console.error(e); }
    }
    if (optimizedCoverPath && fs.existsSync(optimizedCoverPath)) {
      try { fs.unlinkSync(optimizedCoverPath); } catch (e) { console.error(e); }
    }
  }
};

/* =========================
  DELETE BOOK
========================= */
export const deleteBook = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);

    if (!book) {
      return res.status(404).json({
        success: false,
        message: "Book not found",
      });
    }

    await cleanupBookStorageTargets(book, "all");
    await Book.deleteOne({ _id: req.params.id });

    clearCache(CACHE_KEY);

    return res.json({
      success: true,
      message: "Deleted successfully",
    });
  } catch (err) {
    console.error("DELETE ERROR:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};
