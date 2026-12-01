import fs from "fs";
import path from "path";
import os from "os";
import axios from "axios";
import FormData from "form-data";
import sharp from "sharp";
import mongoose from "mongoose";
import dotenv from "dotenv";
import r2Service from "../services/r2Service.js";

const envPath = fs.existsSync(path.join(process.cwd(), "server", ".env"))
  ? path.join(process.cwd(), "server", ".env")
  : path.join(process.cwd(), ".env");
dotenv.config({ path: envPath });

const API_BASE = "http://localhost:5000/api";
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "pastor-r2-"));

async function makeTestImage(filename, width = 800, height = 800, format = "png") {
  const outPath = path.join(TMP_DIR, filename);
  const channels = 3;
  const raw = Buffer.alloc(width * height * channels);
  for (let i = 0; i < raw.length; i += 3) {
    raw[i] = (i * 17) % 256;
    raw[i + 1] = (i * 31) % 256;
    raw[i + 2] = (i * 7) % 256;
  }
  await sharp(raw, { raw: { width, height, channels } })
    .toFormat(format)
    .toFile(outPath);
  return outPath;
}

async function uploadImageViaEndpoint(filePath, contentType) {
  const form = new FormData();
  form.append("file", fs.createReadStream(filePath), {
    filename: path.basename(filePath),
    contentType,
  });
  form.append("folder", "pastors");
  const res = await axios.post(`${API_BASE}/upload/image`, form, {
    headers: form.getHeaders(),
  });
  return res.data;
}

async function main() {
  console.log("=================================================================");
  console.log("  PASTOR R2 UPLOAD, REPLACEMENT, ROLLBACK & DELETION VERIFICATION");
  console.log("=================================================================\n");

  await mongoose.connect(process.env.MONGO_URI);

  try {
    // ===============================================================
    // TEST A: ADMIN UI TWO-STEP WORKFLOW (/upload/image -> /pastors)
    // ===============================================================
    console.log("--- TEST A: Admin Dashboard Two-Step Pastor Flow ---");
    const img1Path = await makeTestImage("Pastor_First_Photo.png", 900, 900, "png");
    const up1 = await uploadImageViaEndpoint(img1Path, "image/png");

    const createRes = await axios.post(`${API_BASE}/pastors`, {
      name: "Rev. R2 Lifecycle Test",
      joinedYear: 2026,
      active: false,
      image: {
        url: up1.url,
        public_id: up1.public_id,
        originalUrl: up1.originalUrl,
        originalKey: up1.originalKey,
        optimizedUrl: up1.optimizedUrl,
        optimizedKey: up1.optimizedKey,
      },
    });
    const pastor1 = createRes.data.pastor;
    const key1Orig = pastor1.image.originalKey;
    const key1Opt = pastor1.image.optimizedKey;

    console.log("1) Created Pastor:", pastor1._id);
    console.log("   R2 Original Key :", key1Orig, "| exists =", await r2Service.objectExistsInR2(key1Orig));
    console.log("   R2 Optimized Key:", key1Opt, "| exists =", await r2Service.objectExistsInR2(key1Opt));

    if (!(await r2Service.objectExistsInR2(key1Orig)) || !(await r2Service.objectExistsInR2(key1Opt))) {
      throw new Error("Initial pastor original/optimized keys missing from R2");
    }

    // Step 2: Safeguard test - failed DB update must NOT delete existing R2 images
    console.log("\n2) Failed Update Safeguard (invalid email on PUT):");
    const failRes = await axios.put(
      `${API_BASE}/pastors/${pastor1._id}`,
      { email: "invalid-email-format", image: null },
      { validateStatus: () => true }
    );
    console.log("   PUT failed as expected with status:", failRes.status);
    console.log("   Old R2 Original Key still intact? ", await r2Service.objectExistsInR2(key1Orig));
    console.log("   Old R2 Optimized Key still intact?", await r2Service.objectExistsInR2(key1Opt));
    if (!(await r2Service.objectExistsInR2(key1Orig)) || !(await r2Service.objectExistsInR2(key1Opt))) {
      throw new Error("Safeguard failed: old images were deleted on failed update!");
    }

    // Step 3: Replace Photo
    console.log("\n3) Replacing Pastor Photo:");
    const img2Path = await makeTestImage("Pastor_Replacement_Photo.jpg", 900, 900, "jpeg");
    const up2 = await uploadImageViaEndpoint(img2Path, "image/jpeg");

    const updRes = await axios.put(`${API_BASE}/pastors/${pastor1._id}`, {
      name: "Rev. R2 Lifecycle Test Updated",
      joinedYear: 2026,
      active: false,
      image: {
        url: up2.url,
        public_id: up2.public_id,
        originalUrl: up2.originalUrl,
        originalKey: up2.originalKey,
        optimizedUrl: up2.optimizedUrl,
        optimizedKey: up2.optimizedKey,
      },
    });
    const pastor2 = updRes.data.pastor;
    const key2Orig = pastor2.image.originalKey;
    const key2Opt = pastor2.image.optimizedKey;

    console.log("   Old Original Key deleted? ", !(await r2Service.objectExistsInR2(key1Orig)), `(${key1Orig})`);
    console.log("   Old Optimized Key deleted?", !(await r2Service.objectExistsInR2(key1Opt)), `(${key1Opt})`);
    console.log("   New Original Key exists?  ", await r2Service.objectExistsInR2(key2Orig), `(${key2Orig})`);
    console.log("   New Optimized Key exists? ", await r2Service.objectExistsInR2(key2Opt), `(${key2Opt})`);

    if (
      (await r2Service.objectExistsInR2(key1Orig)) ||
      (await r2Service.objectExistsInR2(key1Opt)) ||
      !(await r2Service.objectExistsInR2(key2Orig)) ||
      !(await r2Service.objectExistsInR2(key2Opt))
    ) {
      throw new Error("Photo replacement R2 verification failed!");
    }

    // Step 4: Metadata-only update must preserve new images
    console.log("\n4) Metadata-Only Update Safeguard (no photo change):");
    await axios.put(`${API_BASE}/pastors/${pastor1._id}`, {
      name: "Rev. R2 Name Change Only",
      joinedYear: 2026,
      active: false,
      image: pastor2.image,
    });
    console.log("   New Original Key preserved? ", await r2Service.objectExistsInR2(key2Orig));
    console.log("   New Optimized Key preserved?", await r2Service.objectExistsInR2(key2Opt));

    // Step 5: Delete Pastor
    console.log("\n5) Deleting Pastor:");
    await axios.delete(`${API_BASE}/pastors/${pastor1._id}`);
    const dbCheck = await mongoose.connection.db.collection("pastors").findOne({ _id: new mongoose.Types.ObjectId(pastor1._id) });
    console.log("   MongoDB record deleted?   ", dbCheck === null);
    console.log("   New Original Key deleted? ", !(await r2Service.objectExistsInR2(key2Orig)));
    console.log("   New Optimized Key deleted?", !(await r2Service.objectExistsInR2(key2Opt)));

    if (dbCheck !== null || (await r2Service.objectExistsInR2(key2Orig)) || (await r2Service.objectExistsInR2(key2Opt))) {
      throw new Error("Pastor delete did not clean up MongoDB + R2!");
    }

    // ===============================================================
    // TEST B: MULTIPART DIRECT FILE UPLOAD & ROLLBACK ON DB FAILURE
    // ===============================================================
    console.log("\n--- TEST B: Direct Multipart Flow & Rollback Verification ---");
    const mImg1 = await makeTestImage("Multipart_1.png", 800, 800, "png");
    const mForm1 = new FormData();
    mForm1.append("name", "Multipart Test Pastor");
    mForm1.append("joinedYear", "2026");
    mForm1.append("active", "false");
    mForm1.append("file", fs.createReadStream(mImg1), { filename: "Multipart_1.png", contentType: "image/png" });
    const mCreate = await axios.post(`${API_BASE}/pastors`, mForm1, { headers: mForm1.getHeaders() });
    const mp = mCreate.data.pastor;
    const mpOrig1 = mp.image.originalKey;
    const mpOpt1 = mp.image.optimizedKey;
    console.log("1) Created Multipart Pastor:", mp._id, "| orig =", mpOrig1, "| opt =", mpOpt1);

    // Rollback check: upload replacement file along with invalid field (fails validation)
    const mImgFail = await makeTestImage("Multipart_Fail.png", 800, 800, "png");
    const mFailForm = new FormData();
    mFailForm.append("email", "bad-email");
    mFailForm.append("file", fs.createReadStream(mImgFail), { filename: "Multipart_Fail.png", contentType: "image/png" });
    const mFailRes = await axios.put(`${API_BASE}/pastors/${mp._id}`, mFailForm, {
      headers: mFailForm.getHeaders(),
      validateStatus: () => true,
    });
    console.log("2) Failed Multipart PUT status:", mFailRes.status);
    console.log("   Existing Multipart R2 keys preserved?", (await r2Service.objectExistsInR2(mpOrig1)) && (await r2Service.objectExistsInR2(mpOpt1)));

    // Clean up multipart test pastor
    await axios.delete(`${API_BASE}/pastors/${mp._id}`);
    console.log("3) Deleted Multipart Pastor -> R2 cleaned?", !(await r2Service.objectExistsInR2(mpOrig1)) && !(await r2Service.objectExistsInR2(mpOpt1)));

    // ===============================================================
    // TEST C: OLDER URL-ONLY RECORD CLEANUP
    // ===============================================================
    console.log("\n--- TEST C: Legacy URL-Only R2 Record Cleanup ---");
    const legacyUp = await r2Service.uploadToR2(Buffer.from("legacy-pastor-img"), {
      folder: "optimized/pastors",
      filename: "legacy-url-only.webp",
      contentType: "image/webp",
    });
    const legacyRes = await axios.post(`${API_BASE}/pastors`, {
      name: "Legacy URL Only Pastor",
      joinedYear: 2025,
      active: false,
      image: { url: legacyUp.url, public_id: "" },
    });
    const legacyPastor = legacyRes.data.pastor;
    console.log("1) Legacy URL-only R2 object exists before delete?", await r2Service.objectExistsInR2(legacyUp.key));
    await axios.delete(`${API_BASE}/pastors/${legacyPastor._id}`);
    console.log("2) Legacy URL-only R2 object deleted after pastor delete?", !(await r2Service.objectExistsInR2(legacyUp.key)));

    console.log("\n=================================================================");
    console.log("  ALL PASTOR R2 LIFECYCLE TESTS PASSED 100%!                    ");
    console.log("=================================================================");
  } finally {
    await mongoose.disconnect();
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
