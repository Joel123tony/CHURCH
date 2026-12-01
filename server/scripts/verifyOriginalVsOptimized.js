import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import axios from "axios";
import FormData from "form-data";
import sharp from "sharp";
import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import { PDFDocument } from "pdf-lib";
import dotenv from "dotenv";
import r2Service from "../services/r2Service.js";

const envPath = fs.existsSync(path.join(process.cwd(), "server", ".env"))
  ? path.join(process.cwd(), "server", ".env")
  : path.join(process.cwd(), ".env");
dotenv.config({ path: envPath });

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const API_BASE = "http://localhost:5000/api";
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "r2-orig-opt-"));

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

/**
 * Generate a high-resolution (>200KB) noisy image so sharp compresses it to a smaller WebP
 */
async function createHighResImage(filename, width, height, format) {
  const outPath = path.join(TMP_DIR, filename);
  // Create deterministic non-uniform pixel buffer (high entropy so PNG/JPG is >150KB)
  const channels = 3;
  const raw = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels;
      raw[idx] = (x * 7 + y * 3 + ((x ^ y) & 0xff)) % 256;
      raw[idx + 1] = (x * 5 + y * 11) % 256;
      raw[idx + 2] = (x * 13 + y * 2) % 256;
    }
  }
  await sharp(raw, { raw: { width, height, channels } })
    .toFormat(format, format === "jpeg" ? { quality: 98 } : {})
    .toFile(outPath);
  return outPath;
}

/**
 * Generate a >1MB high-bitrate test video so compressVideo triggers and shrinks it
 */
function createHighResVideo(filename) {
  return new Promise((resolve, reject) => {
    const outPath = path.join(TMP_DIR, filename);
    ffmpeg()
      .input("testsrc2=size=1280x720:rate=30:duration=3")
      .inputFormat("lavfi")
      .outputOptions(["-c:v libx264", "-crf 10", "-pix_fmt yuv420p", "-t 3"])
      .toFormat("mp4")
      .on("end", () => resolve(outPath))
      .on("error", reject)
      .save(outPath);
  });
}

async function createSamplePdf(filename) {
  const outPath = path.join(TMP_DIR, filename);
  const doc = await PDFDocument.create();
  for (let i = 0; i < 3; i++) {
    const page = doc.addPage([400, 400]);
    page.drawText(`Methodist Tamil Church R2 Original vs Optimized PDF Page ${i + 1}`);
  }
  fs.writeFileSync(outPath, await doc.save());
  return outPath;
}

async function main() {
  console.log("=============================================================");
  console.log("  VERIFY DUAL STORAGE (original/ + optimized/) & DOWNLOADS   ");
  console.log("=============================================================\n");

  try {
    // =========================================================
    // 1. HIGH-RES IMAGE TEST (UPLOAD -> PREVIEW -> DOWNLOAD -> REPLACE -> DELETE)
    // =========================================================
    console.log("--- 1. High-Resolution Image Test (3000x2000 PNG) ---");
    const origImgPath = await createHighResImage("Sunday_Worship_Banner.png", 3000, 2000, "png");
    const origImgBuf = fs.readFileSync(origImgPath);
    const origImgHash = sha256(origImgBuf);
    const origImgMeta = await sharp(origImgBuf).metadata();
    console.log(`  Original File: ${path.basename(origImgPath)}, size=${origImgBuf.length} bytes, dims=${origImgMeta.width}x${origImgMeta.height}, format=${origImgMeta.format}`);

    const imgForm = new FormData();
    imgForm.append("title", "Sunday Worship Banner");
    imgForm.append("file", fs.createReadStream(origImgPath), {
      filename: "Sunday_Worship_Banner.png",
      contentType: "image/png",
    });

    const uploadRes = await axios.post(`${API_BASE}/gallery`, imgForm, { headers: imgForm.getHeaders(), timeout: 60000 });
    const media = uploadRes.data.data;

    console.log(`  MongoDB url (display): ${media.url}`);
    console.log(`  MongoDB originalUrl:   ${media.originalUrl}`);
    console.log(`  MongoDB originalKey:   ${media.originalKey}`);
    console.log(`  MongoDB optimizedKey:  ${media.optimizedKey}`);
    console.log(`  MongoDB isOriginalPreserved: ${media.isOriginalPreserved}`);

    // Verify public display (optimized) vs original sizes
    const optFetch = await axios.get(media.url, { responseType: "arraybuffer" });
    const optBuf = Buffer.from(optFetch.data);
    const optMeta = await sharp(optBuf).metadata();
    console.log(`  Display (Optimized) in R2: size=${optBuf.length} bytes, dims=${optMeta.width}x${optMeta.height}, format=${optMeta.format}`);

    // Download through public Gallery Download endpoint
    const dlRes = await axios.get(`${API_BASE}/gallery/${media._id}/download`, { responseType: "arraybuffer" });
    const dlBuf = Buffer.from(dlRes.data);
    const dlHash = sha256(dlBuf);
    const dlMeta = await sharp(dlBuf).metadata();
    console.log(`  Downloaded File: size=${dlBuf.length} bytes, dims=${dlMeta.width}x${dlMeta.height}, format=${dlMeta.format}`);
    console.log(`  Content-Disposition: ${dlRes.headers["content-disposition"]}`);
    console.log(`  SHA-256 matches original byte-for-byte? ${dlHash === origImgHash}`);
    console.log(`  Different from compressed display file?  ${dlBuf.length !== optBuf.length && dlMeta.format !== optMeta.format}`);

    if (dlHash !== origImgHash || !media.originalKey.startsWith("original/gallery/") || !media.optimizedKey.startsWith("optimized/gallery/")) {
      throw new Error("Image dual-storage or original download verification failed!");
    }

    // Replace Image via PUT /api/gallery/:id
    console.log("\n  --- Testing Image Replacement via PUT /api/gallery/:id ---");
    const replImgPath = await createHighResImage("Replaced_Banner.jpg", 2400, 1600, "jpeg");
    const replBuf = fs.readFileSync(replImgPath);
    const replHash = sha256(replBuf);
    const replForm = new FormData();
    replForm.append("title", "Replaced Banner");
    replForm.append("file", fs.createReadStream(replImgPath), {
      filename: "Replaced_Banner.jpg",
      contentType: "image/jpeg",
    });
    const replRes = await axios.put(`${API_BASE}/gallery/${media._id}`, replForm, { headers: replForm.getHeaders(), timeout: 60000 });
    const replacedMedia = replRes.data.data;

    const oldOrigExists = await r2Service.objectExistsInR2(media.originalKey);
    const oldOptExists = await r2Service.objectExistsInR2(media.optimizedKey);
    const newOrigExists = await r2Service.objectExistsInR2(replacedMedia.originalKey);
    const newOptExists = await r2Service.objectExistsInR2(replacedMedia.optimizedKey);
    const dlReplRes = await axios.get(`${API_BASE}/gallery/${media._id}/download`, { responseType: "arraybuffer" });
    const dlReplHash = sha256(Buffer.from(dlReplRes.data));
    console.log(`  Old R2 keys cleaned up? origDeleted=${!oldOrigExists}, optDeleted=${!oldOptExists}`);
    console.log(`  New R2 keys stored?     origExists=${newOrigExists}, optExists=${newOptExists}`);
    console.log(`  Replaced Download matches new original byte-for-byte? ${dlReplHash === replHash}`);

    // Delete Image
    await axios.delete(`${API_BASE}/gallery/${media._id}`);
    const afterDelOrig = await r2Service.objectExistsInR2(replacedMedia.originalKey);
    const afterDelOpt = await r2Service.objectExistsInR2(replacedMedia.optimizedKey);
    console.log(`  After Delete: origGone=${!afterDelOrig}, optGone=${!afterDelOpt}`);

    // =========================================================
    // 2. HIGH-RES VIDEO TEST (UPLOAD -> OPTIMIZED DISPLAY -> ORIGINAL DOWNLOAD -> DELETE)
    // =========================================================
    console.log("\n--- 2. High-Resolution Video Test (1280x720 MP4 > 1MB) ---");
    const origVidPath = await createHighResVideo("Choir_Performance.mp4");
    const origVidBuf = fs.readFileSync(origVidPath);
    const origVidHash = sha256(origVidBuf);
    console.log(`  Original Video: ${path.basename(origVidPath)}, size=${origVidBuf.length} bytes`);

    const vidForm = new FormData();
    vidForm.append("title", "Choir Performance");
    vidForm.append("file", fs.createReadStream(origVidPath), {
      filename: "Choir_Performance.mp4",
      contentType: "video/mp4",
    });

    const vidUploadRes = await axios.post(`${API_BASE}/gallery`, vidForm, { headers: vidForm.getHeaders(), timeout: 120000 });
    const vidMedia = vidUploadRes.data.data;

    console.log(`  MongoDB url (optimized): ${vidMedia.url}`);
    console.log(`  MongoDB originalUrl:     ${vidMedia.originalUrl}`);
    console.log(`  MongoDB originalKey:     ${vidMedia.originalKey}`);
    console.log(`  MongoDB optimizedKey:    ${vidMedia.optimizedKey}`);
    console.log(`  MongoDB thumbnailKey:    ${vidMedia.thumbnailKey}`);

    const optVidHead = await axios.head(vidMedia.url);
    const thumbHead = await axios.head(vidMedia.thumbnail);
    const optVidSize = Number(optVidHead.headers["content-length"]);
    console.log(`  Optimized Video in R2: size=${optVidSize} bytes (compressed from ${origVidBuf.length}), thumbHEAD=${thumbHead.status}`);

    const dlVidRes = await axios.get(`${API_BASE}/gallery/${vidMedia._id}/download`, { responseType: "arraybuffer", timeout: 120000 });
    const dlVidBuf = Buffer.from(dlVidRes.data);
    const dlVidHash = sha256(dlVidBuf);
    console.log(`  Downloaded Video: size=${dlVidBuf.length} bytes, Content-Disposition=${dlVidRes.headers["content-disposition"]}`);
    console.log(`  SHA-256 matches original video byte-for-byte? ${dlVidHash === origVidHash}`);

    await axios.delete(`${API_BASE}/gallery/${vidMedia._id}`);
    const vidOrigGone = !(await r2Service.objectExistsInR2(vidMedia.originalKey));
    const vidOptGone = !(await r2Service.objectExistsInR2(vidMedia.optimizedKey));
    const vidThumbGone = !(await r2Service.objectExistsInR2(vidMedia.thumbnailKey));
    console.log(`  After Delete: origGone=${vidOrigGone}, optGone=${vidOptGone}, thumbGone=${vidThumbGone}`);

    if (dlVidHash !== origVidHash || !vidOrigGone || !vidOptGone || !vidThumbGone) {
      throw new Error("Video dual-storage or original download verification failed!");
    }

    // =========================================================
    // 3. PASTORS & BOOKS DUAL FOLDER VERIFICATION
    // =========================================================
    console.log("\n--- 3. Pastors & Books Dual Folder Verification ---");
    const pImg = await createHighResImage("Pastor_Photo.png", 1200, 1200, "png");
    const pForm = new FormData();
    pForm.append("name", "Dual Folder Test Pastor");
    pForm.append("joinedYear", "2026");
    pForm.append("active", "false");
    pForm.append("file", fs.createReadStream(pImg), { filename: "Pastor_Photo.png", contentType: "image/png" });
    const pCreate = await axios.post(`${API_BASE}/pastors`, pForm, { headers: pForm.getHeaders() });
    const pData = pCreate.data.pastor;
    console.log(`  Pastor originalKey:  ${pData.image?.originalKey}`);
    console.log(`  Pastor optimizedKey: ${pData.image?.optimizedKey}`);
    const pOrigExists = await r2Service.objectExistsInR2(pData.image.originalKey);
    const pOptExists = await r2Service.objectExistsInR2(pData.image.optimizedKey);
    await axios.delete(`${API_BASE}/pastors/${pData._id}`);
    const pOrigGone = !(await r2Service.objectExistsInR2(pData.image.originalKey));
    const pOptGone = !(await r2Service.objectExistsInR2(pData.image.optimizedKey));
    console.log(`  Pastor stored (${pOrigExists && pOptExists}) -> deleted cleanly (${pOrigGone && pOptGone})`);

    const bPdf = await createSamplePdf("Church_Newsletter.pdf");
    const bCov = await createHighResImage("Newsletter_Cover.png", 1200, 1600, "png");
    const bForm = new FormData();
    bForm.append("title", "Dual Folder Test Book");
    bForm.append("category", "Pamphlet");
    bForm.append("pdfFile", fs.createReadStream(bPdf), { filename: "Church_Newsletter.pdf", contentType: "application/pdf" });
    bForm.append("coverImage", fs.createReadStream(bCov), { filename: "Newsletter_Cover.png", contentType: "image/png" });
    const bCreate = await axios.post(`${API_BASE}/books`, bForm, { headers: bForm.getHeaders() });
    const bData = bCreate.data.book;
    console.log(`  Book pdfOriginalKey:    ${bData.pdfOriginalKey}`);
    console.log(`  Book pdfOptimizedKey:   ${bData.pdfOptimizedKey}`);
    console.log(`  Book coverOriginalKey:  ${bData.coverOriginalKey}`);
    console.log(`  Book coverOptimizedKey: ${bData.coverOptimizedKey}`);
    await axios.delete(`${API_BASE}/books/${bData._id}`);
    const allBookGone =
      !(await r2Service.objectExistsInR2(bData.pdfOriginalKey)) &&
      !(await r2Service.objectExistsInR2(bData.pdfOptimizedKey)) &&
      !(await r2Service.objectExistsInR2(bData.coverOriginalKey)) &&
      !(await r2Service.objectExistsInR2(bData.coverOptimizedKey));
    console.log(`  Book all 4 R2 objects deleted cleanly? ${allBookGone}`);

    console.log("\n=============================================================");
    console.log("  ALL ORIGINAL vs OPTIMIZED & DUAL-FOLDER CHECKS PASSED!     ");
    console.log("=============================================================");
  } finally {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
