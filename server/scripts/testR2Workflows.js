import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import r2Service from "../services/r2Service.js";

const envPath = fs.existsSync(path.join(process.cwd(), "server", ".env"))
  ? path.join(process.cwd(), "server", ".env")
  : path.join(process.cwd(), ".env");
dotenv.config({ path: envPath });

async function runTestSuite() {
  console.log("=================================================");
  console.log("       CLOUDFLARE R2 INTEGRATION TEST SUITE      ");
  console.log("=================================================");

  const isConfigured = r2Service.isR2Configured();
  console.log(`R2 Configuration Status: ${isConfigured ? "CONFIGURED (LIVE)" : "NOT CONFIGURED (DRY RUN)"}`);

  if (!isConfigured) {
    console.warn("\n⚠️ Notice: Cloudflare R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME) are pending in server/.env.");
    console.warn("  Verifying service interfaces, key builders, and mock handlers...\n");
  }

  // Test 1: Key generation and folder hierarchy
  console.log("Test 1: Folder Key Builders");
  const galleryImageKey = r2Service.buildR2Key("mtc-padikuppam/gallery/images", "test-worship.jpg");
  const galleryVideoKey = r2Service.buildR2Key("mtc-padikuppam/gallery/videos", "sunday-service.mp4");
  const pastorImageKey = r2Service.buildR2Key("mtc-padikuppam/pastors/profile-images", "rev-stephenraj.webp");
  const bookPdfKey = r2Service.buildR2Key("mtc-padikuppam/books/pdfs", "quarterly-report.pdf");
  const bookCoverKey = r2Service.buildR2Key("mtc-padikuppam/books/covers", "quarterly-cover.png");
  const lyricsKey = r2Service.buildR2Key("mtc-padikuppam/song-lyrics", "hymn-101.pptx");

  console.log(`  Gallery Image: ${galleryImageKey}`);
  console.log(`  Gallery Video: ${galleryVideoKey}`);
  console.log(`  Pastor Profile: ${pastorImageKey}`);
  console.log(`  Book PDF:      ${bookPdfKey}`);
  console.log(`  Book Cover:    ${bookCoverKey}`);
  console.log(`  Song Lyrics:   ${lyricsKey}`);

  // Test 2: Public URL formatting
  console.log("\nTest 2: Public URL Generation");
  const testUrl = r2Service.getPublicUrl(galleryImageKey);
  console.log(`  Generated Public URL: ${testUrl}`);

  if (isConfigured) {
    console.log("\n--- Executing Live R2 Operations ---");

    // Create a temporary dummy test buffer
    const testBuffer = Buffer.from("Hello Cloudflare R2 - Methodist Tamil Church Verification");
    const testPdfBuffer = Buffer.from("%PDF-1.4 ... test pdf content ...");

    // 1. Upload gallery image
    console.log("1. Testing Gallery Image Upload...");
    const uploadRes = await r2Service.uploadToR2(testBuffer, {
      folder: "mtc-padikuppam/gallery/images",
      filename: "test-gallery.jpg",
      contentType: "image/jpeg",
    });
    console.log(`  Upload result: success=${uploadRes.success}, key=${uploadRes.key}, url=${uploadRes.url}`);

    // 2. Check existence
    console.log("2. Testing Object Exists...");
    const exists = await r2Service.objectExistsInR2(uploadRes.key);
    console.log(`  Object exists in bucket: ${exists}`);

    // 3. Test PDF Upload
    console.log("3. Testing Document / PDF Upload...");
    const pdfRes = await r2Service.uploadToR2(testPdfBuffer, {
      folder: "mtc-padikuppam/books/pdfs",
      filename: "test-doc.pdf",
      contentType: "application/pdf",
    });
    console.log(`  PDF upload result: success=${pdfRes.success}, key=${pdfRes.key}`);

    // 4. Test File Replacement
    console.log("4. Testing File Replacement...");
    const replaceRes = await r2Service.replaceInR2(uploadRes.key, testBuffer, {
      folder: "mtc-padikuppam/gallery/images",
      filename: "test-gallery-replaced.jpg",
      contentType: "image/jpeg",
    });
    console.log(`  Replaced result: newKey=${replaceRes.key}`);

    // 5. Test File Deletion
    console.log("5. Testing File Deletion...");
    const del1 = await r2Service.deleteFromR2(replaceRes.key);
    const del2 = await r2Service.deleteFromR2(pdfRes.key);
    console.log(`  Deletion results: del1=${del1.success}, del2=${del2.success}`);
  }

  console.log("\n=================================================");
  console.log("           TEST SUITE EXECUTION COMPLETE         ");
  console.log("=================================================");
}

runTestSuite().catch(console.error);
