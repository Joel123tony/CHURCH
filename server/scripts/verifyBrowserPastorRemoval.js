import puppeteer from "puppeteer";
import axios from "axios";
import FormData from "form-data";
import sharp from "sharp";
import fs from "fs";
import os from "os";
import path from "path";

const API_BASE = "http://localhost:5000/api";
const tmpImg = path.join(os.tmpdir(), "p-browser-test.png");
const raw = Buffer.alloc(400 * 400 * 3, 120);
await sharp(raw, { raw: { width: 400, height: 400, channels: 3 } }).png().toFile(tmpImg);

let testId = null;
const browser = await puppeteer.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

try {
  // 1. Upload pastor image via Admin /upload/image + POST /pastors
  const form = new FormData();
  form.append("file", fs.createReadStream(tmpImg), { filename: "p-browser-test.png", contentType: "image/png" });
  form.append("folder", "pastors");
  const up = await axios.post(`${API_BASE}/upload/image`, form, { headers: form.getHeaders() });

  const create = await axios.post(`${API_BASE}/pastors`, {
    name: "BrowserVerifyPastor",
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
  testId = create.data.pastor._id;
  const uploadedUrl = create.data.pastor.image.url;
  console.log("1) Test pastor created with R2 url:", uploadedUrl);

  const page = await browser.newPage();
  await page.goto("http://localhost:5173/", { waitUntil: "networkidle2", timeout: 30000 });
  await page.waitForSelector("#pastor img", { timeout: 15000 });

  // Verify Current Pastor (#pastor img) displays SVG placeholder since Rev. Stephenraj has no image
  const currentImgSrc = await page.$eval("#pastor img", (el) => el.getAttribute("src"));
  console.log("   Current Pastor (#pastor img) is default placeholder?", currentImgSrc?.startsWith("data:image/svg+xml"), "| actual:", currentImgSrc?.slice(0, 60));

  // 2. Search for BrowserVerifyPastor in #pastor and confirm R2 image appears
  await page.focus('#pastor input[type="text"]');
  await page.type('#pastor input[type="text"]', "BrowserVerifyPastor");
  await page.keyboard.press("Enter");
  await page.waitForSelector('img[alt="BrowserVerifyPastor"]', { timeout: 10000 });
  const beforeRemovalSrc = await page.$eval('img[alt="BrowserVerifyPastor"]', (el) => el.getAttribute("src"));
  console.log("2) Before removal modal img src matches R2 URL?", beforeRemovalSrc === uploadedUrl);

  // 3. Remove the image from Admin (PUT with image: null)
  await axios.put(`${API_BASE}/pastors/${testId}`, {
    name: "BrowserVerifyPastor",
    joinedYear: 2026,
    active: true,
    image: null,
  });
  console.log("3) Removed image via PUT /api/pastors/:id (image: null)");

  // 4. Refresh the public page
  await page.reload({ waitUntil: "networkidle2", timeout: 30000 });
  await page.waitForSelector("#pastor img", { timeout: 15000 });
  const afterMainCardSrc = await page.$eval("#pastor img", (el) => el.getAttribute("src"));
  console.log("4a) After refresh Main Current Pastor Card (#pastor img) is default placeholder?", afterMainCardSrc?.startsWith("data:image/svg+xml"));

  await page.waitForSelector("#pastor input[type='text']", { timeout: 15000 });
  await page.focus('#pastor input[type="text"]');
  await page.type('#pastor input[type="text"]', "BrowserVerifyPastor");
  await page.keyboard.press("Enter");
  await page.waitForSelector('img[alt="BrowserVerifyPastor"]', { timeout: 10000 });

  const afterRemovalSrc = await page.$eval('img[alt="BrowserVerifyPastor"]', (el) => el.getAttribute("src"));
  console.log("4b) After page refresh modal img src is default placeholder?", afterRemovalSrc?.startsWith("data:image/svg+xml"));
  console.log("5) Old R2 URL still present?", afterMainCardSrc === uploadedUrl || afterRemovalSrc === uploadedUrl);

  if (beforeRemovalSrc !== uploadedUrl || !afterMainCardSrc?.startsWith("data:image/svg+xml") || !afterRemovalSrc?.startsWith("data:image/svg+xml")) {
    throw new Error("Browser verification mismatch!");
  }
} finally {
  await browser.close();
  if (testId) await axios.delete(`${API_BASE}/pastors/${testId}`).catch(() => {});
  if (fs.existsSync(tmpImg)) fs.unlinkSync(tmpImg);
}
