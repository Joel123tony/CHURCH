import cloudinary from "./cloudinary.js";
import { deleteFromR2, isR2Configured } from "../services/r2Service.js";

const DEFAULT_CLOUD_NAME = "dhqc0n23k";
const DEFAULT_API_KEY = "147858671311895";
const DEFAULT_API_SECRET = "w9w03p-pKz3WLq4W6TykTn1ByiU";

/**
 * Universal delete utility that deletes from Cloudflare R2 and/or Cloudinary
 */
export const deleteFromCloudinary = async (public_id, resource_type = "image") => {
  try {
    if (!public_id) {
      console.warn("⚠️ Delete skipped: no public_id / key provided");
      return {
        success: false,
        message: "No public_id provided",
      };
    }

    console.log("🗑️ Deleting asset:", public_id);

    // If R2 is configured, attempt delete from R2
    let r2Result = null;
    if (isR2Configured()) {
      r2Result = await deleteFromR2(public_id);
    }

    // If it's a legacy Cloudinary asset or R2 is not configured, also destroy in Cloudinary
    let cloudinaryResult = null;
    try {
      const cloud_name = process.env.CLOUDINARY_CLOUD_NAME || DEFAULT_CLOUD_NAME;
      const api_key = process.env.CLOUDINARY_API_KEY || DEFAULT_API_KEY;
      const api_secret = process.env.CLOUDINARY_API_SECRET || DEFAULT_API_SECRET;

      cloudinaryResult = await cloudinary.uploader.destroy(public_id, {
        cloud_name,
        api_key,
        api_secret,
        resource_type,
        invalidate: true,
      });
      console.log("✅ Cloudinary destroy result:", cloudinaryResult);
    } catch (cErr) {
      // Non-fatal if item already wasn't in Cloudinary
      console.warn("Cloudinary destroy non-fatal notice:", cErr.message);
    }

    return {
      success: true,
      result: r2Result?.result || cloudinaryResult,
    };
  } catch (err) {
    console.error("❌ Delete error:", err);
    return {
      success: false,
      message: err.message || "Delete failed",
    };
  }
};

export default deleteFromCloudinary;
