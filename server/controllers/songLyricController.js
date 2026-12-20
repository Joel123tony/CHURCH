import SongLyric from "../models/SongLyric.js";
import { uploadToCloudinary } from "../utils/uploadToCloudinary.js";
import { deleteFromCloudinary } from "../utils/deleteFromCloudinary.js";
import { extractLyricsText, generateSongPPT, generateTxtToPPT } from "../utils/pptUtils.js";
import fs from "fs";
import { translate } from "@vitalets/google-translate-api";
import crypto from "crypto";
import mongoose from "mongoose";
import { GoogleGenAI } from "@google/genai";
import { tamilToThanglish } from "../utils/tamilToThanglish.js";

/* =========================
   EXTRACT PREVIEW
========================= */
export const extractPreview = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Song file is required" });
    }

    // Check for duplicate file before extraction
    const fileBuffer = fs.readFileSync(req.file.path);
    const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    const existingByHash = await SongLyric.findOne({ fileHash });
    const existingByName = await SongLyric.findOne({ 
      originalFileName: req.file.originalname, 
      fileHash: { $exists: false } 
    });

    if (existingByHash || existingByName) {
      if (req.file && req.file.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(409).json({ exists: true, message: "This song file already exists." });
    }

    let lyricsText = "";
    try {
      lyricsText = await extractLyricsText(req.file.path);
    } catch (e) {
      console.error("Extraction failed:", e);
      // Fail gracefully: empty lyrics, needs review
      if (req.file && req.file.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(200).json({
        success: true,
        data: {
          lyricsTamil: "",
          lyricsThanglish: "",
          thanglishStatus: "needs_review",
          thanglishSource: "manual" // Admin will have to type it manually
        }
      });
    }

    let lyricsTamil = "";
    let lyricsThanglish = "";
    let thanglishStatus = "needs_review";
    let thanglishSource = "manual";

    const hasTamil = /[\u0B80-\u0BFF]/.test(lyricsText);
    const hasEnglish = /[a-zA-Z]/.test(lyricsText);

    if (hasTamil && !hasEnglish) {
      // Case 1: Only Tamil
      lyricsTamil = lyricsText;
      try {
        const transResult = await translate(lyricsText, { to: 'en' });
        if (transResult.raw && transResult.raw.sentences) {
            const translitObj = transResult.raw.sentences.find(s => s.src_translit);
            if (translitObj) {
                lyricsThanglish = translitObj.src_translit;
                thanglishStatus = "available";
                thanglishSource = "generated";
            }
        }
      } catch (e) {
        console.error("Transliteration failed:", e);
        // Fallback handled nicely
        thanglishStatus = "needs_review";
      }
    } else if (!hasTamil && hasEnglish) {
      // Case 3: Only English/Thanglish
      lyricsThanglish = lyricsText;
      thanglishStatus = "available";
      thanglishSource = "extracted";
    } else if (hasTamil && hasEnglish) {
      // Case 2: Contains both
      lyricsTamil = lyricsText;
      thanglishStatus = "available";
      thanglishSource = "extracted";
    } else {
      // Fallback
      lyricsTamil = lyricsText;
    }

    // Clean up file since it's just a preview
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    return res.status(200).json({ success: true, data: { lyricsTamil, lyricsThanglish, thanglishStatus, thanglishSource } });
  } catch (err) {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* =========================
   REGENERATE THANGLISH
========================= */
export const regenerateThanglish = async (req, res) => {
  try {
    const { songId, lyricsTamil, strictGemini = false } = req.body;

    if (!lyricsTamil || typeof lyricsTamil !== "string" || lyricsTamil.trim() === "") {
      return res.status(422).json({
        success: false,
        message: "Tamil lyrics are required",
        code: "MISSING_LYRICS_TAMIL",
      });
    }

    if (songId && !mongoose.isValidObjectId(songId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid songId provided",
        code: "INVALID_SONG_ID",
      });
    }

    let existingSong = null;
    if (songId) {
      existingSong = await SongLyric.findById(songId);
      if (!existingSong) {
        return res.status(404).json({
          success: false,
          message: "Song not found",
          code: "SONG_NOT_FOUND",
        });
      }
    }

    let generatedThanglish = "";
    let errorReason = "";
    let geminiErrorStatus = 502;
    const GEMINI_TIMEOUT_MS = 10000;

    // 1. Try Gemini if configured
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (geminiKey && geminiKey !== "your_gemini_api_key_here") {
      let timeoutId;
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const prompt = `Transliterate the following Tamil text into natural readable Thanglish using Latin characters. Do not translate the meaning. Preserve every line break and blank line exactly. Return only the transliterated text.
Tamil Text:
${lyricsTamil}`;

        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            const timeoutErr = new Error("Gemini API request timed out");
            timeoutErr.code = "GEMINI_TIMEOUT";
            reject(timeoutErr);
          }, GEMINI_TIMEOUT_MS);
        });

        const response = await Promise.race([
          ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: { temperature: 0.1 },
          }),
          timeoutPromise,
        ]);

        if (response?.text) {
          generatedThanglish = response.text.replace(/```[\s\S]*?\n/g, "").replace(/```/g, "").trim();
        }
      } catch (geminiError) {
        const msg = geminiError?.message || "Unknown Gemini error";
        console.error("Gemini AI transliteration error:", msg);
        errorReason = "Gemini AI failed: " + msg;
        geminiErrorStatus = geminiError?.code === "GEMINI_TIMEOUT" ? 504 : 502;
      } finally {
        clearTimeout(timeoutId);
      }
    } else {
      errorReason = "GEMINI_API_KEY environment variable is not configured";
      geminiErrorStatus = 503;
    }

    if (!generatedThanglish && strictGemini) {
      return res.status(geminiErrorStatus).json({
        success: false,
        message: "Thanglish generation via Gemini failed.",
        code: geminiErrorStatus === 504 ? "GEMINI_TIMEOUT" : "GEMINI_UNAVAILABLE",
        reason: errorReason,
      });
    }

    // 2. Fallback to Google Translate transliteration endpoint
    if (!generatedThanglish) {
      try {
        const axios = (await import("axios")).default;
        const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=ta&tl=en&dt=t&dt=rm";
        const body = new URLSearchParams({ q: lyricsTamil }).toString();
        const gtxRes = await axios.post(url, body, {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 8000,
        });

        if (Array.isArray(gtxRes.data?.[0])) {
          const translitParts = gtxRes.data[0]
            .map((seg) => (Array.isArray(seg) && typeof seg[3] === "string" ? seg[3] : ""))
            .filter(Boolean);
          if (translitParts.length > 0) {
            generatedThanglish = translitParts.join("\n").trim();
          }
        }
      } catch (gtxError) {
        console.warn("Google Translate fallback unavailable:", gtxError?.response?.status || gtxError?.message);
        errorReason = errorReason
          ? `${errorReason} | Google Translate API unavailable: ${gtxError?.message}`
          : `Google Translate API unavailable: ${gtxError?.message}`;
      }
    }

    // 3. Deterministic phonetic Tamil-to-Thanglish fallback (never fails or rate-limits)
    if (!generatedThanglish) {
      generatedThanglish = tamilToThanglish(lyricsTamil).trim();
    }

    if (!generatedThanglish) {
      return res.status(500).json({
        success: false,
        message: "Failed to generate Thanglish. Please check the lyrics input.",
        reason: errorReason,
      });
    }

    if (existingSong) {
      existingSong.lyricsThanglish = generatedThanglish;
      existingSong.thanglishStatus = "available";
      existingSong.thanglishSource = "generated";
      await existingSong.save();
    }

    return res.status(200).json({
      success: true,
      data: {
        lyricsThanglish: generatedThanglish,
        titleEnglish: generatedThanglish,
      },
    });
  } catch (err) {
    console.error("Regenerate Thanglish error:", err?.message || err);
    return res.status(500).json({
      success: false,
      message: "Thanglish regeneration failed: " + (err?.message || "Internal error"),
    });
  }
};

/* =========================
   UPLOAD SONG
========================= */
const VALID_THANGLISH_STATUSES = ["available", "needs_review"];
const VALID_THANGLISH_SOURCES = ["generated", "manual", "extracted"];

const normalizeOptionalString = (value) => (typeof value === "string" ? value : "");

const findDuplicateSongByTitles = async ({ titleTamil, titleEnglish, excludeId = null }) => {
  const escapeRegex = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const orConditions = [];

  if (titleTamil) {
    const tamilRegex = new RegExp(`^${escapeRegex(titleTamil)}$`, "i");
    orConditions.push({ titleTamil: tamilRegex }, { title: tamilRegex }, { titleEnglish: tamilRegex });
  }

  if (titleEnglish) {
    const englishRegex = new RegExp(`^${escapeRegex(titleEnglish)}$`, "i");
    orConditions.push({ titleEnglish: englishRegex }, { titleTamil: englishRegex });
  }

  if (orConditions.length === 0) return null;

  const query = excludeId ? { _id: { $ne: excludeId }, $or: orConditions } : { $or: orConditions };
  return SongLyric.findOne(query);
};

export const uploadSong = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Song file is required" });
    }
    
    const { titleTamil, titleEnglish, lyricsText, lyricsThanglish, thanglishStatus, thanglishSource } = req.body;
    const cleanTitleTamil = normalizeOptionalString(titleTamil).trim();
    const cleanTitleEnglish = normalizeOptionalString(titleEnglish).trim();

    if (!cleanTitleTamil) {
       return res.status(400).json({ success: false, message: "Tamil title is required" });
    }

    const duplicateSong = await findDuplicateSongByTitles({
      titleTamil: cleanTitleTamil,
      titleEnglish: cleanTitleEnglish,
    });

    if (duplicateSong) {
      return res.status(409).json({ success: false, message: "This song name already exists. Please use a different song name." });
    }

    const fileBuffer = fs.readFileSync(req.file.path);
    const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    // 1. Upload original file to storage as raw
    const result = await uploadToCloudinary(req.file.path, {
      folder: "mtc-padikuppam/song-lyrics",
      resource_type: "raw", // important for ppt/txt
    });

    const cleanLyricsThanglish = normalizeOptionalString(lyricsThanglish);
    const resolvedThanglishStatus = VALID_THANGLISH_STATUSES.includes(thanglishStatus)
      ? thanglishStatus
      : cleanLyricsThanglish.trim()
        ? "available"
        : "needs_review";
    const resolvedThanglishSource = VALID_THANGLISH_SOURCES.includes(thanglishSource)
      ? thanglishSource
      : "manual";

    // 2. Save to DB
    const song = await SongLyric.create({
      title: cleanTitleTamil, // fallback
      normalizedTitle: cleanTitleTamil.toLowerCase(),
      titleTamil: cleanTitleTamil,
      titleEnglish: cleanTitleEnglish,
      lyricsText: normalizeOptionalString(lyricsText),
      lyricsThanglish: cleanLyricsThanglish,
      thanglishStatus: resolvedThanglishStatus,
      thanglishSource: resolvedThanglishSource,
      originalFileUrl: result.url,
      originalFileType: req.file.originalname.split('.').pop().toLowerCase(),
      originalFileName: req.file.originalname,
      fileHash,
    });

    return res.status(201).json({ success: true, data: song });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (e) {
        console.error("Cleanup error:", e);
      }
    }
  }
};

/* =========================
   GET ALL SONGS (WITH SEARCH & SORT)
========================= */
export const getSongs = async (req, res) => {
  try {
    const { search, sort = "newest", serviceOnly, isServiceSong, isService } = req.query;
    const conditions = [];

    if (search) {
      conditions.push({
        $or: [
          { title: { $regex: search, $options: "i" } },
          { normalizedTitle: { $regex: search, $options: "i" } },
          { titleTamil: { $regex: search, $options: "i" } },
          { titleEnglish: { $regex: search, $options: "i" } },
        ],
      });
    }

    if (serviceOnly === "true" || isServiceSong === "true" || isService === "true") {
      conditions.push({ isServiceSong: true });
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};

    let sortOption = { createdAt: -1 };
    if (sort === "oldest") sortOption = { createdAt: 1 };
    if (sort === "alphabetical") sortOption = { titleEnglish: 1, titleTamil: 1, title: 1 }; 

    const songs = await SongLyric.find(query)
      .select("-lyricsText -lyricsThanglish") // Exclude heavy text payload
      .sort(sortOption)
      .lean();

    const total = await SongLyric.countDocuments();

    return res.json({ success: true, data: songs, total });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* =========================
   TOGGLE SERVICE SONG FLAG (ADMIN)
========================= */
export const toggleServiceSong = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid song ID." });
    }

    const song = await SongLyric.findById(req.params.id);
    if (!song) {
      return res.status(404).json({ success: false, message: "Song not found." });
    }

    const requestedFlag =
      typeof req.body?.isServiceSong === "boolean"
        ? req.body.isServiceSong
        : typeof req.body?.isService === "boolean"
          ? req.body.isService
          : !song.isServiceSong;

    song.isServiceSong = requestedFlag;
    await song.save();

    return res.json({ success: true, data: song });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* =========================
   GET SINGLE SONG (FOR VIEWING LYRICS)
========================= */
export const getSongById = async (req, res) => {
  try {
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ success: false, message: "Invalid song ID." });
    }
    const song = await SongLyric.findById(req.params.id).lean();
    if (!song) return res.status(404).json({ success: false, message: "Song not found." });
    return res.json({ success: true, data: song });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* =========================
   OFFLINE SYNC: BATCH FETCH FULL SONGS BY IDS
========================= */
export const getSongsOfflineBatch = async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const validIds = [...new Set(rawIds.filter((id) => mongoose.isValidObjectId(id)))].slice(0, 50);

    if (validIds.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const songs = await SongLyric.find({ _id: { $in: validIds } }).lean();
    return res.json({ success: true, data: songs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* =========================
   UPDATE SONG (TITLE OR REPLACE FILE)
========================= */
export const updateSong = async (req, res) => {
  try {
    const song = await SongLyric.findById(req.params.id);
    if (!song) return res.status(404).json({ success: false, message: "Song not found" });

    const { titleTamil, titleEnglish, lyricsText, lyricsThanglish, thanglishStatus, thanglishSource } = req.body;
    const hasTitleTamil = titleTamil !== undefined;
    const hasTitleEnglish = titleEnglish !== undefined;
    const cleanTitleTamil = normalizeOptionalString(titleTamil).trim();
    const cleanTitleEnglish = normalizeOptionalString(titleEnglish).trim();

    if (hasTitleTamil && !cleanTitleTamil) {
      return res.status(400).json({ success: false, message: "Tamil title is required" });
    }

    if (cleanTitleTamil || cleanTitleEnglish) {
      const duplicateSong = await findDuplicateSongByTitles({
        titleTamil: cleanTitleTamil,
        titleEnglish: cleanTitleEnglish,
        excludeId: req.params.id,
      });

      if (duplicateSong) {
        return res.status(409).json({ success: false, message: "This song name already exists. Please use a different song name." });
      }
    }

    // Update fields if provided
    if (cleanTitleTamil) {
       song.title = cleanTitleTamil;
       song.normalizedTitle = cleanTitleTamil.toLowerCase();
       song.titleTamil = cleanTitleTamil;
    }
    if (hasTitleEnglish) song.titleEnglish = cleanTitleEnglish;
    if (lyricsText !== undefined) song.lyricsText = normalizeOptionalString(lyricsText);
    if (lyricsThanglish !== undefined) {
      const cleanLyricsThanglish = normalizeOptionalString(lyricsThanglish);
      song.lyricsThanglish = cleanLyricsThanglish;
      if (!VALID_THANGLISH_STATUSES.includes(thanglishStatus) && !cleanLyricsThanglish.trim()) {
        song.thanglishStatus = "needs_review";
      }
    }
    if (VALID_THANGLISH_STATUSES.includes(thanglishStatus)) song.thanglishStatus = thanglishStatus;
    if (VALID_THANGLISH_SOURCES.includes(thanglishSource)) song.thanglishSource = thanglishSource;

    // Replace file if provided
    if (req.file) {
      // 1. Delete old file from storage (R2 or Cloudinary)
      if (song.originalFileUrl) {
        const isR2Url =
          song.originalFileUrl.includes("r2.dev") ||
          song.originalFileUrl.includes("r2.cloudflarestorage.com") ||
          (process.env.R2_PUBLIC_URL && song.originalFileUrl.startsWith(process.env.R2_PUBLIC_URL));

        if (isR2Url) {
          await deleteFromCloudinary(song.originalFileUrl, "raw").catch((e) =>
            console.error("R2 delete failed", e)
          );
        } else if (song.originalFileUrl.includes("cloudinary")) {
          const publicId = song.originalFileUrl.split("/").slice(-2).join("/").split(".")[0];
          await deleteFromCloudinary(publicId, "raw").catch((e) =>
            console.error("Cloudinary delete failed", e)
          );
        }
      }

      // 2. Upload new file
      const result = await uploadToCloudinary(req.file.path, {
        folder: "mtc-padikuppam/song-lyrics",
        resource_type: "raw",
      });

      const fileBuffer = fs.readFileSync(req.file.path);
      const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

      song.originalFileUrl = result.url;
      song.originalFileType = req.file.originalname.split('.').pop().toLowerCase();
      song.originalFileName = req.file.originalname;
      song.fileHash = fileHash;
    }

    await song.save();

    return res.json({ success: true, data: song });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (e) {
        console.error("Cleanup error:", e);
      }
    }
  }
};

/* =========================
   DELETE SONG
========================= */
export const deleteSong = async (req, res) => {
  try {
    const song = await SongLyric.findById(req.params.id);
    if (!song) return res.status(404).json({ success: false, message: "Song not found" });

    if (song.originalFileUrl) {
      const isR2Url =
        song.originalFileUrl.includes("r2.dev") ||
        song.originalFileUrl.includes("r2.cloudflarestorage.com") ||
        (process.env.R2_PUBLIC_URL && song.originalFileUrl.startsWith(process.env.R2_PUBLIC_URL));

      if (isR2Url) {
        await deleteFromCloudinary(song.originalFileUrl, "raw").catch((e) =>
          console.error("R2 delete failed", e)
        );
      } else if (song.originalFileUrl.includes("cloudinary")) {
        const publicId = song.originalFileUrl.split("/").slice(-2).join("/").split(".")[0];
        await deleteFromCloudinary(publicId, "raw").catch((e) =>
          console.error("Cloudinary delete failed", e)
        );
      }
    }

    await song.deleteOne();
    return res.json({ success: true, message: "Song deleted successfully" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* =========================
   DOWNLOAD GENERATED PPT
========================= */
export const downloadSongPPT = async (req, res) => {
  try {
    const song = await SongLyric.findById(req.params.id);
    if (!song) return res.status(404).json({ success: false, message: "Song not found" });

    // Stream the dynamically generated PPTX directly to the response
    await generateSongPPT(song.title, song.lyricsText, res);
    
  } catch (err) {
    console.error("Error generating PPT:", err);
    return res.status(500).json({ success: false, message: "Failed to generate PowerPoint" });
  }
};

/* =========================
   GENERATE TXT TO PPT
========================= */
export const generateTxtPPT = async (req, res) => {
  try {
    const song = await SongLyric.findById(req.params.id);
    if (!song) return res.status(404).json({ success: false, message: "Song not found" });

    if (!song.lyricsText || song.lyricsText.trim() === "") {
        return res.status(400).json({ success: false, message: "Song has no usable lyrics to generate PPT." });
    }

    const titleToUse = song.titleTamil || song.title || "Song";
    const language = req.query.language || 'tamil';
    
    // Stream the dynamically generated PPTX directly to the response
    await generateTxtToPPT(titleToUse, song.lyricsText, song.lyricsThanglish, language, res);
    
  } catch (err) {
    console.error("Error generating TXT PPT:", err);
    return res.status(500).json({ success: false, message: "Failed to generate PowerPoint from TXT" });
  }
};
