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
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "pub-pastor-"));

async function makeImg(name) {
  const out = path.join(TMP_DIR, name);
  const raw = Buffer.alloc(600 * 600 * 3);
  for (let i = 0; i < raw.length; i += 3) {
    raw[i] = 84;
    raw[i + 1] = (i * 5) % 255;
    raw[i + 2] = 27;
  }
  await sharp(raw, { raw: { width: 600, height: 600, channels: 3 } }).png().toFile(out);
  return out;
}

async function main() {
  console.log("===============================================================");
  console.log("   PUBLIC PASTOR IMAGE REMOVAL & CACHE INVALIDATION TEST       ");
  console.log("===============================================================\n");

  await mongoose.connect(process.env.MONGO_URI);

  let createdId = null;
  try {
    // Snapshot existing current pastor so we verify it remains 100% untouched
    const currentBefore = await mongoose.connection.db.collection("pastors").findOne({ isCurrent: true });
    console.log("Existing current pastor:", currentBefore?.name, "| image.url:", currentBefore?.image?.url || "(none)");

    // 1. Upload pastor image via Admin /upload/image + POST /pastors
    const imgPath = await makeImg("Public_Check_Pastor.png");
    const form = new FormData();
    form.append("file", fs.createReadStream(imgPath), { filename: "Public_Check_Pastor.png", contentType: "image/png" });
    form.append("folder", "pastors");
    const up = await axios.post(`${API_BASE}/upload/image`, form, { headers: form.getHeaders() });

    const createRes = await axios.post(`${API_BASE}/pastors`, {
      name: "Verify Public Cache Pastor",
      joinedYear: 2026,
      active: true,
      image: {
        url: up.data.url,
        public_id: up.data.public_id,
        originalUrl: up.data.originalUrl,
        originalKey: up.data.originalKey,
        optimizedUrl: up.data.optimizedUrl,
        optimizedKey: up.data.optimizedKey,
      },
    });
    createdId = createRes.data.pastor._id;
    const origKey = createRes.data.pastor.image.originalKey;
    const optKey = createRes.data.pastor.image.optimizedKey;
    console.log("1) Created test pastor:", createdId);
    console.log("   R2 keys exist:", await r2Service.objectExistsInR2(origKey), await r2Service.objectExistsInR2(optKey));

    // 2. Warm ALL public caches (home + pastors + pastors/public)
    const home1 = await axios.get(`${API_BASE}/home`);
    const pub1 = await axios.get(`${API_BASE}/pastors/public`);
    const all1 = await axios.get(`${API_BASE}/pastors`);
    const foundBefore = pub1.data.pastors.find((p) => String(p._id) === String(createdId));
    console.log("2) Public API before removal shows image.url:", Boolean(foundBefore?.image?.url));
    console.log("   /api/home Cache-Control:", home1.headers["cache-control"]);
    console.log("   /api/pastors Cache-Control:", all1.headers["cache-control"]);

    // 3. Remove the pastor's image from Admin (PUT with image: null)
    const updRes = await axios.put(`${API_BASE}/pastors/${createdId}`, {
      name: "Verify Public Cache Pastor",
      joinedYear: 2026,
      active: true,
      image: null,
    });
    console.log("3) Updated pastor with image: null -> returned image.url:", JSON.stringify(updRes.data.pastor.image.url));

    // 4. Immediately verify BOTH R2 objects deleted AND ALL public endpoints immediately reflect empty image!
    const origExistsAfter = await r2Service.objectExistsInR2(origKey);
    const optExistsAfter = await r2Service.objectExistsInR2(optKey);

    const home2 = await axios.get(`${API_BASE}/home`);
    const pub2 = await axios.get(`${API_BASE}/pastors/public`);
    const all2 = await axios.get(`${API_BASE}/pastors`);

    const foundInPub = pub2.data.pastors.find((p) => String(p._id) === String(createdId));
    const foundInAll = all2.data.pastors.find((p) => String(p._id) === String(createdId));

    console.log("4) R2 objects deleted? origGone:", !origExistsAfter, "| optGone:", !optExistsAfter);
    console.log("   Public /api/pastors/public immediate image.url:", JSON.stringify(foundInPub?.image?.url));
    console.log("   Public /api/pastors immediate image.url:       ", JSON.stringify(foundInAll?.image?.url));
    console.log("   Pastor record preserved in DB?                 ", Boolean(foundInPub && foundInAll));

    // Verify existing current pastor untouched
    const currentAfter = await mongoose.connection.db.collection("pastors").findOne({ isCurrent: true });
    const otherUntouched = currentAfter?.image?.url === currentBefore?.image?.url;
    console.log("   Other pastor's image unaffected?               ", otherUntouched);

    if (
      origExistsAfter ||
      optExistsAfter ||
      foundInPub?.image?.url !== "" ||
      foundInAll?.image?.url !== "" ||
      !foundInPub ||
      !otherUntouched ||
      !String(home2.headers["cache-control"]).includes("no-store")
    ) {
      throw new Error("Verification failed!");
    }

    console.log("\n===============================================================");
    console.log("   ALL PUBLIC PASTOR IMAGE REMOVAL CHECKS PASSED!             ");
    console.log("===============================================================");
  } finally {
    if (createdId) {
      await axios.delete(`${API_BASE}/pastors/${createdId}`).catch(() => {});
      console.log("Cleaned up test pastor:", createdId);
    }
    await mongoose.disconnect();
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
