import fs from "fs";
import path from "path";
import os from "os";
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
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "r2-verify-"));

async function createSampleImage(filename, format) {
  const outPath = path.join(TMP_DIR, filename);
  await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: { r: 84, g: 9, b: 27 },
    },
  })
    .toFormat(format)
    .toFile(outPath);
  return outPath;
}

function createSampleVideo(filename, format) {
  return new Promise((resolve, reject) => {
    const outPath = path.join(TMP_DIR, filename);
    ffmpeg()
      .input("color=c=0x54091b:s=160x120:d=1")
      .inputFormat("lavfi")
      .outputOptions(["-c:v libx264", "-pix_fmt yuv420p", "-t 1"])
      .toFormat(format)
      .on("end", () => resolve(outPath))
      .on("error", reject)
      .save(outPath);
  });
}

async function createSamplePdf(filename) {
  const outPath = path.join(TMP_DIR, filename);
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 200]);
  page.drawText("Methodist Tamil Church R2 Test PDF");
  const bytes = await doc.save();
  fs.writeFileSync(outPath, bytes);
  return outPath;
}

function createDummyFile(filename, content = "test content") {
  const outPath = path.join(TMP_DIR, filename);
  fs.writeFileSync(outPath, content);
  return outPath;
}

async function uploadForm(endpoint, filePath, mimeType, extraFields = {}, fieldName = "file") {
  const form = new FormData();
  for (const [k, v] of Object.entries(extraFields)) {
    form.append(k, v);
  }
  form.append(fieldName, fs.createReadStream(filePath), {
    filename: path.basename(filePath),
    contentType: mimeType,
  });

  return axios.post(`${API_BASE}${endpoint}`, form, {
    headers: form.getHeaders(),
    timeout: 60000,
    validateStatus: () => true,
  });
}

async function main() {
  console.log("=================================================");
  console.log("   END-TO-END ADMIN UPLOAD & R2 VERIFICATION     ");
  console.log("=================================================\n");

  const results = [];

  try {
    // 1. Test Images: JPG, JPEG, PNG, WebP via /api/upload/image & /api/gallery
    console.log("--- 1. Testing Image Uploads (JPG, JPEG, PNG, WebP) ---");
    const imageCases = [
      { ext: "jpg", mime: "image/jpeg", fmt: "jpeg" },
      { ext: "jpg-alt", mime: "image/jpg", fmt: "jpeg", filename: "test-alt.jpg" },
      { ext: "jpeg", mime: "image/jpeg", fmt: "jpeg" },
      { ext: "png", mime: "image/png", fmt: "png" },
      { ext: "webp", mime: "image/webp", fmt: "webp" },
    ];

    for (const c of imageCases) {
      const fname = c.filename || `sample.${c.ext}`;
      const fpath = await createSampleImage(fname, c.fmt);
      const res = await uploadForm("/upload/image", fpath, c.mime, {
        folder: "mtc-padikuppam/pastors/profile-images",
      });
      const ok = res.status === 200 && res.data?.success && res.data?.url?.includes(process.env.R2_PUBLIC_URL);
      let headStatus = null;
      if (ok) {
        const head = await axios.head(res.data.url).catch((e) => ({ status: e.response?.status || 500 }));
        headStatus = head.status;
        await r2Service.deleteFromR2(res.data.public_id);
      }
      console.log(`  [${c.ext.toUpperCase()} / ${c.mime}] status=${res.status}, R2_URL=${ok}, HEAD=${headStatus}, key=${res.data?.public_id}`);
      results.push({ test: `Image ${c.ext} (${c.mime})`, pass: ok && headStatus === 200 });
    }

    // 2. Test Gallery Single Upload, Preview URL, Metadata Update, Download, and Delete (Image + Video MP4 & MOV)
    console.log("\n--- 2. Testing Gallery Upload, Thumbnail, Download & Delete (PNG, MP4, MOV) ---");
    const pngPath = await createSampleImage("gallery-test.png", "png");
    const gImgRes = await uploadForm("/gallery", pngPath, "image/png", {
      title: "R2 Verify Gallery Image",
      eventDate: "2026-12-01",
    });
    const gImgId = gImgRes.data?.data?._id;
    const gImgUrl = gImgRes.data?.data?.url;
    const gImgKey = gImgRes.data?.data?.public_id;
    const gImgOk = gImgRes.status === 201 && gImgUrl?.includes(process.env.R2_PUBLIC_URL);
    console.log(`  Gallery Image Upload: status=${gImgRes.status}, url=${gImgUrl}, key=${gImgKey}`);

    // Update metadata
    let metaOk = false;
    if (gImgId) {
      const upd = await axios.put(`${API_BASE}/gallery/${gImgId}`, {
        title: "R2 Verify Gallery Image Updated",
        eventDate: "2026-12-02",
      });
      metaOk = upd.status === 200 && upd.data?.data?.title === "R2 Verify Gallery Image Updated";
      console.log(`  Gallery Metadata Update: status=${upd.status}, updatedTitle=${upd.data?.data?.title}`);

      // Download stream endpoint
      const dl = await axios.get(`${API_BASE}/gallery/${gImgId}/download`, { responseType: "arraybuffer" });
      console.log(`  Gallery Download Stream: status=${dl.status}, content-disposition=${dl.headers["content-disposition"]}`);

      // Delete from Gallery & R2
      const del = await axios.delete(`${API_BASE}/gallery/${gImgId}`);
      const stillExists = await r2Service.objectExistsInR2(gImgKey);
      console.log(`  Gallery Delete: status=${del.status}, existsInR2AfterDelete=${stillExists}`);
      results.push({ test: "Gallery Image Lifecycle (Upload -> Update -> Download -> Delete)", pass: gImgOk && metaOk && dl.status === 200 && del.status === 200 && !stillExists });
    }

    // Videos: MP4 and MOV
    for (const v of [
      { filename: "sample.mp4", fmt: "mp4", mime: "video/mp4" },
      { filename: "sample.mov", fmt: "mov", mime: "video/quicktime" },
    ]) {
      const vPath = await createSampleVideo(v.filename, v.fmt);
      const vRes = await uploadForm("/gallery", vPath, v.mime, {
        title: `R2 Verify ${v.fmt.toUpperCase()} Video`,
      });
      const vData = vRes.data?.data;
      const vOk = vRes.status === 201 && vData?.url?.includes(process.env.R2_PUBLIC_URL);
      let videoHead = null;
      let thumbHead = null;
      if (vOk) {
        videoHead = (await axios.head(vData.url).catch((e) => ({ status: e.response?.status || 500 }))).status;
        if (vData.thumbnail) {
          thumbHead = (await axios.head(vData.thumbnail).catch((e) => ({ status: e.response?.status || 500 }))).status;
        }
        await axios.delete(`${API_BASE}/gallery/${vData._id}`);
      }
      const videoExistsAfterDel = vData?.public_id ? await r2Service.objectExistsInR2(vData.public_id) : false;
      const thumbKey = vData?.public_id ? vData.public_id.replace(/\.[^/.]+$/, ".jpg") : null;
      const thumbExistsAfterDel = thumbKey ? await r2Service.objectExistsInR2(thumbKey) : false;

      console.log(`  Gallery Video [${v.fmt.toUpperCase()}]: status=${vRes.status}, videoHEAD=${videoHead}, thumbHEAD=${thumbHead}, cleanedR2=${!videoExistsAfterDel && !thumbExistsAfterDel}`);
      results.push({
        test: `Gallery Video ${v.fmt.toUpperCase()} (Upload + Thumbnail + R2 Cleanup)`,
        pass: vOk && videoHead === 200 && thumbHead === 200 && !videoExistsAfterDel && !thumbExistsAfterDel,
      });
    }

    // 3. Test Pastors Upload, Replacement & Delete
    console.log("\n--- 3. Testing Pastor Image Upload, Replace & Delete ---");
    const pastorImg1 = await createSampleImage("pastor1.webp", "webp");
    const pastorImg2 = await createSampleImage("pastor2.png", "png");
    const pForm1 = new FormData();
    pForm1.append("name", "Test Verification Pastor");
    pForm1.append("joinedYear", "2026");
    pForm1.append("active", "false");
    pForm1.append("file", fs.createReadStream(pastorImg1), { filename: "pastor1.webp", contentType: "image/webp" });
    const pCreate = await axios.post(`${API_BASE}/pastors`, pForm1, { headers: pForm1.getHeaders(), validateStatus: () => true });
    const pastorObj = pCreate.data?.pastor || pCreate.data?.data;
    const pKey1 = pastorObj?.image?.public_id;
    const pUrl1 = pastorObj?.image?.url;
    console.log(`  Pastor Create: status=${pCreate.status}, url=${pUrl1}, key=${pKey1}`);

    let pReplaceOk = false;
    let pDeleteOk = false;
    if (pastorObj?._id) {
      const pForm2 = new FormData();
      pForm2.append("name", "Test Verification Pastor Updated");
      pForm2.append("file", fs.createReadStream(pastorImg2), { filename: "pastor2.png", contentType: "image/png" });
      const pUpd = await axios.put(`${API_BASE}/pastors/${pastorObj._id}`, pForm2, { headers: pForm2.getHeaders(), validateStatus: () => true });
      const updatedPastor = pUpd.data?.pastor || pUpd.data?.data;
      const pKey2 = updatedPastor?.image?.public_id;
      const oldDeleted = pKey1 ? !(await r2Service.objectExistsInR2(pKey1)) : false;
      const newExists = pKey2 ? await r2Service.objectExistsInR2(pKey2) : false;
      pReplaceOk = pUpd.status === 200 && oldDeleted && newExists;
      console.log(`  Pastor Replace Image: status=${pUpd.status}, oldDeleted=${oldDeleted}, newExists=${newExists}`);

      const pDel = await axios.delete(`${API_BASE}/pastors/${pastorObj._id}`, { validateStatus: () => true });
      const deletedFromR2 = pKey2 ? !(await r2Service.objectExistsInR2(pKey2)) : false;
      pDeleteOk = pDel.status === 200 && deletedFromR2;
      console.log(`  Pastor Delete: status=${pDel.status}, deletedFromR2=${deletedFromR2}`);
    }
    results.push({ test: "Pastor Image Lifecycle (Upload -> Replace -> Delete)", pass: pCreate.status === 201 && pReplaceOk && pDeleteOk });

    // 4. Test Books / PDF Upload, Replace & Delete
    console.log("\n--- 4. Testing Books PDF + Cover Upload, Replace & Delete ---");
    const pdfPath1 = await createSamplePdf("test-book-1.pdf");
    const coverPath1 = await createSampleImage("cover1.png", "png");
    const bForm = new FormData();
    bForm.append("title", "R2 Verification Book");
    bForm.append("category", "Pamphlet");
    bForm.append("pdfFile", fs.createReadStream(pdfPath1), { filename: "test-book-1.pdf", contentType: "application/pdf" });
    bForm.append("coverImage", fs.createReadStream(coverPath1), { filename: "cover1.png", contentType: "image/png" });
    const bCreate = await axios.post(`${API_BASE}/books`, bForm, { headers: bForm.getHeaders(), validateStatus: () => true });
    const book = bCreate.data?.book;
    let bPdfHead = null;
    let bCoverHead = null;
    let bDelOk = false;
    if (book?._id) {
      bPdfHead = (await axios.head(book.pdfUrl).catch((e) => ({ status: e.response?.status || 500 }))).status;
      bCoverHead = (await axios.head(book.coverImageUrl).catch((e) => ({ status: e.response?.status || 500 }))).status;
      console.log(`  Book Create: status=${bCreate.status}, pdfUrl=${book.pdfUrl}, pdfHEAD=${bPdfHead}, coverHEAD=${bCoverHead}`);

      const bDel = await axios.delete(`${API_BASE}/books/${book._id}`, { validateStatus: () => true });
      const pdfExistsAfter = book.pdf_public_id ? await r2Service.objectExistsInR2(book.pdf_public_id) : false;
      const coverExistsAfter = book.cover_public_id ? await r2Service.objectExistsInR2(book.cover_public_id) : false;
      bDelOk = bDel.status === 200 && !pdfExistsAfter && !coverExistsAfter;
      console.log(`  Book Delete: status=${bDel.status}, cleanedR2=${!pdfExistsAfter && !coverExistsAfter}`);
    } else {
      console.log("  Book Create failed:", bCreate.status, bCreate.data);
    }
    results.push({ test: "Books PDF & Cover Upload + R2 Cleanup", pass: bCreate.status === 201 && bPdfHead === 200 && bCoverHead === 200 && bDelOk });

    // 5. Test DOC, DOCX, MP3, WAV against existing endpoints to document exact behavior
    console.log("\n--- 5. Checking DOC, DOCX, MP3, WAV against existing upload routes ---");
    for (const extra of [
      { fname: "doc-test.doc", mime: "application/msword" },
      { fname: "docx-test.docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
      { fname: "audio-test.mp3", mime: "audio/mpeg" },
      { fname: "audio-test.wav", mime: "audio/wav" },
    ]) {
      const fpath = createDummyFile(extra.fname, "dummy test bytes");
      const rUp = await uploadForm("/upload/image", fpath, extra.mime);
      console.log(`  [/api/upload/image with ${extra.fname}] status=${rUp.status}, message="${rUp.data?.message || ""}"`);
    }

    console.log("\n=================================================");
    console.log("              VERIFICATION SUMMARY               ");
    console.log("=================================================");
    results.forEach((r) => console.log(`  ${r.pass ? "PASS" : "FAIL"} - ${r.test}`));
  } finally {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
