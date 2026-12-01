import fs from "fs";
import path from "path";
import axios from "axios";
import mongoose from "mongoose";
import dotenv from "dotenv";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import mime from "mime-types";

// Load environment variables
const envPath = fs.existsSync(path.join(process.cwd(), "server", ".env"))
  ? path.join(process.cwd(), "server", ".env")
  : path.join(process.cwd(), ".env");
dotenv.config({ path: envPath });

// R2 Configuration
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

const MONGO_URI = process.env.MONGO_URI;

/**
 * Format public URL for an R2 key
 */
function getR2PublicUrl(key) {
  const cleanKey = String(key).replace(/^\/+/, "");
  if (R2_PUBLIC_URL) {
    return `${R2_PUBLIC_URL}/${cleanKey}`;
  }
  return `https://${R2_BUCKET_NAME}.${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${cleanKey}`;
}

/**
 * Extract clean R2 key from Cloudinary URL or public_id into target original/ or optimized/ prefix
 */
function deriveR2Key(cloudinaryUrl, publicId, targetPrefix = "original/others") {
  const cleanPrefix = targetPrefix.replace(/^\/+|\/+$/g, "");
  let filename = "";

  if (publicId) {
    filename = path.basename(publicId);
  } else if (cloudinaryUrl && cloudinaryUrl.includes("/upload/")) {
    const parts = cloudinaryUrl.split("/upload/");
    const pathPart = parts[1].replace(/^(?:[a-zA-Z0-9_,:-]+\/)*v\d+\//, "").split("?")[0];
    filename = path.basename(pathPart);
  } else {
    filename = `asset-${Date.now()}`;
  }

  let ext = "";
  if (cloudinaryUrl) {
    const match = cloudinaryUrl.split("?")[0].match(/\.([a-zA-Z0-9]+)$/);
    if (match) ext = `.${match[1].toLowerCase()}`;
  }
  if (ext && !filename.toLowerCase().endsWith(ext)) {
    filename = `${filename}${ext}`;
  }

  return `${cleanPrefix}/${filename}`;
}

/**
 * Determine if a legacy Cloudinary asset was already compressed locally before upload
 */
function isLegacyPreCompressed(urlOrPublicId = "") {
  const name = path.basename(String(urlOrPublicId));
  return name.startsWith("img-out-") || name.startsWith("vid-out-");
}

/**
 * Clean Cloudinary URL to get the original uncompressed source
 */
function getOriginalCloudinaryUrl(url) {
  if (!url || typeof url !== "string") return url;
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;

  // Remove fl_attachment, w_*, q_*, etc. transformations
  const [prefix, rest] = url.split("/upload/");
  const versionMatch = rest.match(/(?:.*\/)?(v\d+\/.*)$/);
  const cleanPath = versionMatch ? versionMatch[1] : rest.replace(/^[^/]+\//, "");
  return `${prefix}/upload/${cleanPath}`;
}

async function runMigration() {
  console.log("=================================================");
  console.log("   CLOUDINARY TO CLOUDFLARE R2 MIGRATION SCRIPT  ");
  console.log("=================================================");

  if (!MONGO_URI) {
    console.error("❌ Fatal: MONGO_URI is not defined.");
    process.exit(1);
  }

  const isR2Ready = Boolean(
    R2_ACCOUNT_ID &&
    R2_ACCESS_KEY_ID &&
    R2_SECRET_ACCESS_KEY &&
    R2_BUCKET_NAME
  );

  if (!isR2Ready) {
    console.warn("⚠️ Warning: R2 credentials are not fully defined in environment variables.");
    console.warn("   Required: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL");
    console.warn("   Running in DRY RUN / INVENTORY mode.\n");
  }

  let s3Client = null;
  if (isR2Ready) {
    s3Client = new S3Client({
      region: "auto",
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
    });
    console.log(`✅ Connected to Cloudflare R2 Client (Bucket: ${R2_BUCKET_NAME})`);
  }

  await mongoose.connect(MONGO_URI);
  console.log("✅ Connected to MongoDB");

  const report = {
    startedAt: new Date().toISOString(),
    isDryRun: !isR2Ready,
    totalDiscovered: 0,
    successful: 0,
    failed: 0,
    skipped: 0,
    details: [],
  };

  /**
   * Helper to transfer single asset
   */
  async function transferAsset({ sourceUrl, targetKey, collection, documentId, fieldName, defaultFolder }) {
    report.totalDiscovered++;
    const originalUrl = getOriginalCloudinaryUrl(sourceUrl);
    const key = targetKey || deriveR2Key(originalUrl, null, defaultFolder);
    const newPublicUrl = getR2PublicUrl(key);

    console.log(`\n[${report.totalDiscovered}] Migrating [${collection}] (${documentId}):`);
    console.log(`  Source: ${originalUrl}`);
    console.log(`  Target Key: ${key}`);
    console.log(`  New URL: ${newPublicUrl}`);

    if (!isR2Ready) {
      report.skipped++;
      report.details.push({
        collection,
        documentId: String(documentId),
        fieldName,
        sourceUrl: originalUrl,
        targetKey: key,
        newUrl: newPublicUrl,
        status: "SKIPPED_DRY_RUN",
      });
      return { key, newPublicUrl, success: true };
    }

    try {
      // 1. Download from Cloudinary
      const downloadResponse = await axios.get(originalUrl, {
        responseType: "arraybuffer",
        timeout: 60000,
        validateStatus: (status) => status < 400,
      });

      const buffer = Buffer.from(downloadResponse.data);
      const contentType =
        downloadResponse.headers["content-type"] ||
        mime.lookup(key) ||
        "application/octet-stream";

      // 2. Upload to Cloudflare R2
      const putCmd = new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
        Metadata: {
          "migrated-from": "cloudinary",
          "migrated-at": new Date().toISOString(),
        },
      });
      await s3Client.send(putCmd);

      // 3. Verify object existence in R2
      const headCmd = new HeadObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
      });
      await s3Client.send(headCmd);

      console.log(`  ✅ Successfully uploaded & verified in R2 (${buffer.length} bytes, ${contentType})`);

      report.successful++;
      report.details.push({
        collection,
        documentId: String(documentId),
        fieldName,
        sourceUrl: originalUrl,
        targetKey: key,
        newUrl: newPublicUrl,
        size: buffer.length,
        contentType,
        status: "SUCCESS",
      });

      return { key, newPublicUrl, success: true, contentType, size: buffer.length };
    } catch (err) {
      console.error(`  ❌ Failed migrating asset: ${err.message}`);
      report.failed++;
      report.details.push({
        collection,
        documentId: String(documentId),
        fieldName,
        sourceUrl: originalUrl,
        targetKey: key,
        error: err.message,
        status: "FAILED",
      });
      return { key, newPublicUrl, success: false, error: err.message };
    }
  }

  // ==========================================
  // 1. MIGRATE BOOKS
  // ==========================================
  console.log("\n--- Checking Books Collection ---");
  const books = await mongoose.connection.db.collection("books").find({
    $or: [
      { pdfUrl: { $regex: "cloudinary", $options: "i" } },
      { coverImageUrl: { $regex: "cloudinary", $options: "i" } },
    ],
  }).toArray();

  for (const book of books) {
    const updateOps = {};

    if (book.pdfUrl && book.pdfUrl.includes("cloudinary")) {
      const targetKey = deriveR2Key(book.pdfUrl, book.pdf_public_id, "original/books");
      const res = await transferAsset({
        sourceUrl: book.pdfUrl,
        targetKey,
        collection: "books",
        documentId: book._id,
        fieldName: "pdfUrl",
        defaultFolder: "original/books",
      });
      if (res.success && isR2Ready) {
        updateOps.pdfUrl = res.newPublicUrl;
        updateOps.pdf_public_id = res.key;
        updateOps.pdfOriginalUrl = res.newPublicUrl;
        updateOps.pdfOriginalKey = res.key;
      }
    }

    if (book.coverImageUrl && book.coverImageUrl.includes("cloudinary")) {
      const preCompressed = isLegacyPreCompressed(book.coverImageUrl);
      const targetPrefix = preCompressed ? "optimized/books" : "original/books";
      const targetKey = deriveR2Key(book.coverImageUrl, book.cover_public_id, targetPrefix);
      const res = await transferAsset({
        sourceUrl: book.coverImageUrl,
        targetKey,
        collection: "books",
        documentId: book._id,
        fieldName: "coverImageUrl",
        defaultFolder: targetPrefix,
      });
      if (res.success && isR2Ready) {
        updateOps.coverImageUrl = res.newPublicUrl;
        updateOps.cover_public_id = res.key;
        if (preCompressed) {
          updateOps.coverOptimizedUrl = res.newPublicUrl;
          updateOps.coverOptimizedKey = res.key;
        } else {
          updateOps.coverOriginalUrl = res.newPublicUrl;
          updateOps.coverOriginalKey = res.key;
        }
      }
    }

    if (Object.keys(updateOps).length > 0) {
      await mongoose.connection.db.collection("books").updateOne(
        { _id: book._id },
        { $set: updateOps }
      );
      console.log(`  📝 Updated Book document: ${book._id}`);
    }
  }

  // ==========================================
  // 2. MIGRATE PASTORS
  // ==========================================
  console.log("\n--- Checking Pastors Collection ---");
  const pastors = await mongoose.connection.db.collection("pastors").find({
    $or: [
      { "image.url": { $regex: "cloudinary", $options: "i" } },
      { photo: { $regex: "cloudinary", $options: "i" } },
    ],
  }).toArray();

  for (const pastor of pastors) {
    const sourceUrl = pastor.image?.url || pastor.photo;
    if (sourceUrl && sourceUrl.includes("cloudinary")) {
      const preCompressed = isLegacyPreCompressed(sourceUrl);
      const targetPrefix = preCompressed ? "optimized/pastors" : "original/pastors";
      const targetKey = deriveR2Key(sourceUrl, pastor.image?.public_id, targetPrefix);
      const res = await transferAsset({
        sourceUrl,
        targetKey,
        collection: "pastors",
        documentId: pastor._id,
        fieldName: "image",
        defaultFolder: targetPrefix,
      });
      if (res.success && isR2Ready) {
        const updateOps = {
          "image.url": res.newPublicUrl,
          "image.public_id": res.key,
          ...(preCompressed
            ? { "image.optimizedUrl": res.newPublicUrl, "image.optimizedKey": res.key }
            : { "image.originalUrl": res.newPublicUrl, "image.originalKey": res.key }),
        };
        if (pastor.photo && pastor.photo.includes("cloudinary")) {
          updateOps.photo = res.newPublicUrl;
        }
        await mongoose.connection.db.collection("pastors").updateOne(
          { _id: pastor._id },
          { $set: updateOps }
        );
        console.log(`  📝 Updated Pastor document: ${pastor._id}`);
      }
    }
  }

  // ==========================================
  // 3. MIGRATE GALLERIES
  // ==========================================
  console.log("\n--- Checking Galleries Collection ---");
  const galleries = await mongoose.connection.db.collection("galleries").find({
    $or: [
      { url: { $regex: "cloudinary", $options: "i" } },
      { originalUrl: { $regex: "cloudinary", $options: "i" } },
      { thumbnail: { $regex: "cloudinary", $options: "i" } },
    ],
  }).toArray();

  for (const item of galleries) {
    const sourceUrl = item.originalUrl || item.url;
    const preCompressed = isLegacyPreCompressed(sourceUrl);
    // Do not falsely label legacy compressed files (`img-out-`, `vid-out-`) as untouched originals
    const targetPrefix = preCompressed ? "optimized/gallery" : "original/gallery";
    const targetKey = deriveR2Key(sourceUrl, item.public_id, targetPrefix);

    const res = await transferAsset({
      sourceUrl,
      targetKey,
      collection: "galleries",
      documentId: item._id,
      fieldName: "url",
      defaultFolder: targetPrefix,
    });

    const updateOps = {};
    if (res.success && isR2Ready) {
      updateOps.url = res.newPublicUrl;
      updateOps.public_id = res.key;
      updateOps.folder = path.dirname(res.key);
      if (preCompressed) {
        updateOps.optimizedUrl = res.newPublicUrl;
        updateOps.optimizedKey = res.key;
        updateOps.originalUrl = null;
        updateOps.originalKey = null;
        updateOps.isOriginalPreserved = false;
      } else {
        updateOps.originalUrl = res.newPublicUrl;
        updateOps.originalKey = res.key;
        updateOps.isOriginalPreserved = true;
      }

      // Migrate thumbnail if separate Cloudinary thumbnail exists
      if (item.thumbnail && item.thumbnail.includes("cloudinary")) {
        const thumbKey = deriveR2Key(item.thumbnail, `${item.public_id}_thumb`, "optimized/gallery");
        const thumbRes = await transferAsset({
          sourceUrl: item.thumbnail,
          targetKey: thumbKey,
          collection: "galleries",
          documentId: item._id,
          fieldName: "thumbnail",
          defaultFolder: "optimized/gallery",
        });
        if (thumbRes.success) {
          updateOps.thumbnail = thumbRes.newPublicUrl;
          updateOps.thumbnailKey = thumbRes.key;
        }
      }

      await mongoose.connection.db.collection("galleries").updateOne(
        { _id: item._id },
        { $set: updateOps }
      );
      console.log(`  📝 Updated Gallery document: ${item._id}`);
    }
  }

  // ==========================================
  // 4. MIGRATE SONG LYRICS
  // ==========================================
  console.log("\n--- Checking Song Lyrics Collection ---");
  const lyrics = await mongoose.connection.db.collection("songlyrics").find({
    originalFileUrl: { $regex: "cloudinary", $options: "i" },
  }).toArray();

  console.log(`Found ${lyrics.length} song lyrics with Cloudinary files.`);

  for (const song of lyrics) {
    const sourceUrl = song.originalFileUrl;
    const targetKey = deriveR2Key(sourceUrl, null, "original/others");

    const res = await transferAsset({
      sourceUrl,
      targetKey,
      collection: "songlyrics",
      documentId: song._id,
      fieldName: "originalFileUrl",
      defaultFolder: "original/others",
    });

    if (res.success && isR2Ready) {
      await mongoose.connection.db.collection("songlyrics").updateOne(
        { _id: song._id },
        { $set: { originalFileUrl: res.newPublicUrl } }
      );
    }
  }

  // ==========================================
  // 5. MIGRATE HARDCODED STATIC ASSETS
  // ==========================================
  console.log("\n--- Migrating Hardcoded Static Church Assets ---");
  const staticChurchImage = "https://res.cloudinary.com/dhqc0n23k/image/upload/v1781002196/church_wfthtv.png";
  const staticRes = await transferAsset({
    sourceUrl: staticChurchImage,
    targetKey: "original/others/church_wfthtv.png",
    collection: "static_assets",
    documentId: "history_church_image",
    fieldName: "History.jsx",
    defaultFolder: "original/others",
  });

  report.completedAt = new Date().toISOString();

  // Save report to file
  const reportPath = path.join(process.cwd(), "server", "scripts", "migration-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log("\n=================================================");
  console.log("             MIGRATION SUMMARY                   ");
  console.log("=================================================");
  console.log(`Total Assets Processed: ${report.totalDiscovered}`);
  console.log(`Successful:             ${report.successful}`);
  console.log(`Failed:                 ${report.failed}`);
  console.log(`Skipped (Dry Run):      ${report.skipped}`);
  console.log(`Report saved to:        ${reportPath}`);
  console.log("=================================================\n");

  await mongoose.disconnect();
}

runMigration().catch((err) => {
  console.error("Migration failed with fatal error:", err);
  process.exit(1);
});
