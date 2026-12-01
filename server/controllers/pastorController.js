import Pastor from "../models/Pastor.js";
import ExcelJS from "exceljs";
import { uploadToCloudinary } from "../utils/uploadToCloudinary.js";
import { deleteFromCloudinary } from "../utils/deleteFromCloudinary.js";
import { deleteDualFromR2, extractR2KeyFromUrl, isR2Configured } from "../services/r2Service.js";
import { getCached, setCached, clearCache } from "../utils/cache.js";
import fs from "fs";

const CACHE_KEY = "pastors_public";

export const clearPastorCaches = () => {
  clearCache(CACHE_KEY);
  clearCache("pastors_current");
  clearCache("home_page_aggregate");
};

const EMPTY_IMAGE = {
  url: "",
  public_id: "",
  originalUrl: "",
  originalKey: "",
  optimizedUrl: "",
  optimizedKey: "",
};

const isR2HostedUrl = (url) => {
  if (!url || typeof url !== "string") return false;
  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  return Boolean(
    (publicBase && url.startsWith(publicBase)) ||
    url.includes(".r2.dev/") ||
    url.includes("r2.cloudflarestorage.com/")
  );
};

const isR2KeyLike = (key, url = "") => {
  if (!key || typeof key !== "string") return false;
  if (isR2HostedUrl(url) || isR2HostedUrl(key)) return true;
  return (
    key.startsWith("original/") ||
    key.startsWith("optimized/") ||
    key.startsWith("mtc-padikuppam/")
  );
};

const collectPastorImageKeys = (imageObj, legacyPhoto = "") => {
  const r2Keys = new Set();
  const cloudinaryIds = new Set();

  if (imageObj && typeof imageObj === "object") {
    if (imageObj.originalKey) r2Keys.add(extractR2KeyFromUrl(imageObj.originalKey));
    if (imageObj.optimizedKey) r2Keys.add(extractR2KeyFromUrl(imageObj.optimizedKey));
    if (imageObj.originalUrl && isR2HostedUrl(imageObj.originalUrl)) {
      r2Keys.add(extractR2KeyFromUrl(imageObj.originalUrl));
    }
    if (imageObj.optimizedUrl && isR2HostedUrl(imageObj.optimizedUrl)) {
      r2Keys.add(extractR2KeyFromUrl(imageObj.optimizedUrl));
    }
    if (imageObj.url && isR2HostedUrl(imageObj.url)) {
      r2Keys.add(extractR2KeyFromUrl(imageObj.url));
    }
    if (imageObj.public_id) {
      const refUrl = imageObj.url || imageObj.optimizedUrl || imageObj.originalUrl || "";
      if (isR2KeyLike(imageObj.public_id, refUrl)) {
        r2Keys.add(extractR2KeyFromUrl(imageObj.public_id));
      } else if (refUrl.includes("res.cloudinary.com") || !refUrl) {
        cloudinaryIds.add(imageObj.public_id);
      }
    }
  }

  if (legacyPhoto && isR2HostedUrl(legacyPhoto)) {
    r2Keys.add(extractR2KeyFromUrl(legacyPhoto));
  }

  return {
    r2Keys: [...r2Keys].filter(Boolean),
    cloudinaryIds: [...cloudinaryIds].filter(Boolean),
  };
};

export const cleanupPastorImageStorage = async (oldImageObj, newImageObj = null, legacyPhoto = "") => {
  const oldTargets = collectPastorImageKeys(oldImageObj, legacyPhoto);
  const newTargets = newImageObj ? collectPastorImageKeys(newImageObj) : { r2Keys: [], cloudinaryIds: [] };

  const newR2Set = new Set(newTargets.r2Keys);
  const newCloudSet = new Set(newTargets.cloudinaryIds);

  const r2ToDelete = oldTargets.r2Keys.filter((k) => !newR2Set.has(k));
  const cloudToDelete = oldTargets.cloudinaryIds.filter((id) => !newCloudSet.has(id));

  if (r2ToDelete.length && isR2Configured()) {
    await deleteDualFromR2(r2ToDelete);
  }

  for (const cid of cloudToDelete) {
    await deleteFromCloudinary(cid).catch((err) =>
      console.warn("Legacy Cloudinary delete warning:", err.message)
    );
  }
};

const toPlainObject = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value;
};

const toText = (value, fallback = "") => {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text === "" ? fallback : text;
};

const toSafeNumber = (value, fallback = undefined) => {
  if (value === undefined || value === null || value === "") return fallback;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toSafeBoolean = (value, fallback = undefined) => {
  if (value === undefined || value === null || value === "") return fallback;

  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off"].includes(normalized)) return false;
  }

  return Boolean(value);
};

const parseMaybeJson = (value) => {
  if (typeof value !== "string") return value;

  const trimmed = value.trim();
  if (!trimmed) return undefined;

  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
};

const normalizeImage = (value) => {
  if (value === null || value === "null") return null;

  const parsed = parseMaybeJson(value);

  if (!parsed) return undefined;

  if (typeof parsed === "string") {
    return {
      url: parsed.trim(),
      public_id: "",
    };
  }

  const obj = toPlainObject(parsed);
  const url = toText(obj.url || obj.secure_url, "");
  const public_id = toText(obj.public_id, "");

  if (!url && !public_id) return undefined;

  return {
    url,
    public_id,
    originalUrl: toText(obj.originalUrl, ""),
    originalKey: toText(obj.originalKey, ""),
    optimizedUrl: toText(obj.optimizedUrl, ""),
    optimizedKey: toText(obj.optimizedKey, ""),
  };
};

const normalizeEducation = (value) => {
  const parsed = parseMaybeJson(value);

  if (Array.isArray(parsed)) {
    return parsed.map((item) => toText(item)).filter(Boolean);
  }

  if (typeof parsed === "string") {
    const text = parsed.trim();
    if (!text) return [];

    if (text.includes(",")) {
      return text
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }

    return [text];
  }

  return [];
};

const normalizeBody = (req) => {
  const body = toPlainObject(req?.validatedBody || req?.body);

  const normalized = {};

  normalized.name = toText(body.name);
  normalized.bio = toText(body.bio, "");
  normalized.education = normalizeEducation(body.education);
  normalized.church =
    toText(body.church, "Methodist Tamil Church Padikuppam") ||
    "Methodist Tamil Church Padikuppam";
  normalized.email = toText(body.email, "");
  normalized.number = toText(body.number ?? body.phone, "");
  normalized.active = toSafeBoolean(body.active ?? body.isActive, true);
  normalized.image = normalizeImage(body.image);

  let serviceHistory = Array.isArray(body.serviceHistory) 
    ? body.serviceHistory.map(sh => ({
        role: toText(sh.role, "Pastor") || "Pastor",
        joinedYear: toSafeNumber(sh.joinedYear),
        leftYear: toSafeNumber(sh.leftYear ?? sh.endYear, null)
      }))
    : [];

  let role = toText(body.role, "Pastor") || "Pastor";
  let joinedYear = toSafeNumber(body.joinedYear);
  let leftYear = toSafeNumber(body.leftYear ?? body.endYear, null);
  let isCurrent = toSafeBoolean(body.isCurrent, false);

  if (serviceHistory.length > 0) {
       const sortedHistory = [...serviceHistory].sort((a, b) => (b.joinedYear || 0) - (a.joinedYear || 0));
       const latest = sortedHistory[0];
       role = latest.role;
       joinedYear = latest.joinedYear;
       leftYear = latest.leftYear;
       isCurrent = serviceHistory.some(sh => !sh.leftYear);
  } else if (joinedYear !== undefined && joinedYear !== null) {
       serviceHistory = [{ role, joinedYear, leftYear }];
       isCurrent = !leftYear;
  }

  normalized.serviceHistory = serviceHistory;
  normalized.role = role;
  normalized.joinedYear = joinedYear;
  normalized.leftYear = leftYear;
  normalized.isCurrent = isCurrent;

  return normalized;
};

const formatPastors = (pastors) => {
  return pastors.map(p => {
    if (!p.serviceHistory || p.serviceHistory.length === 0) {
      if (p.joinedYear !== undefined && p.joinedYear !== null) {
         p.serviceHistory = [{
           role: p.role || "Pastor",
           joinedYear: p.joinedYear,
           leftYear: p.leftYear || null
         }];
      } else {
         p.serviceHistory = [];
      }
    }
    return p;
  });
};

const safeErrorResponse = (res, err, fallbackMessage) => {
  const status =
    err?.status ||
    err?.statusCode ||
    (err?.name === "ValidationError" || err?.name === "CastError"
      ? 400
      : 500);

  if (err?.stack) {
    console.error(err.stack);
  } else {
    console.error(err);
  }

  return res.status(status).json({
    success: false,
    message: err?.message || fallbackMessage,
  });
};

const buildImageFromRequest = async ({ req, existingPastor, body }) => {
  if (req?.file?.path) {
    const upload = await uploadToCloudinary(req.file.path, {
      folder: "pastors",
      originalName: req.file.originalname,
      contentType: req.file.mimetype,
      resource_type: "image",
    });

    const optUrl = upload?.optimizedUrl || upload?.url || upload?.optimized_url || "";
    const optKey = upload?.optimizedKey || upload?.public_id || "";

    return {
      image: {
        url: optUrl,
        public_id: optKey,
        originalUrl: upload?.originalUrl || optUrl,
        originalKey: upload?.originalKey || "",
        optimizedUrl: optUrl,
        optimizedKey: optKey,
      },
      uploadedNew: true,
    };
  }

  // Explicit deletion of image
  if (body?.image === null) {
    return { image: EMPTY_IMAGE, uploadedNew: false };
  }

  if (body?.image && typeof body.image === "object") {
    const newUrl = toText(body.image.url || body.image.secure_url, "");
    const newPublicId = toText(body.image.public_id, "");
    const existingObj = existingPastor?.image || {};
    const sameImage =
      (!newPublicId || newPublicId === existingObj.public_id) &&
      (!newUrl || newUrl === existingObj.url);

    return {
      image: {
        url: newUrl,
        public_id: newPublicId || (sameImage ? toText(existingObj.public_id, "") : ""),
        originalUrl: toText(body.image.originalUrl, sameImage ? toText(existingObj.originalUrl, "") : ""),
        originalKey: toText(body.image.originalKey, sameImage ? toText(existingObj.originalKey, "") : ""),
        optimizedUrl: toText(body.image.optimizedUrl, newUrl),
        optimizedKey: toText(body.image.optimizedKey, newPublicId || (sameImage ? toText(existingObj.optimizedKey, "") : "")),
      },
      uploadedNew: false,
    };
  }

  return { image: existingPastor?.image || EMPTY_IMAGE, uploadedNew: false };
};

const logPastorRequest = (label, req, normalizedBody) => {
  console.log(`[PASTOR] ${label}`, {
    path: req?.originalUrl,
    method: req?.method,
    hasBody: !!req?.body,
    bodyKeys: req?.body ? Object.keys(req.body) : [],
    hasFile: !!req?.file,
    fileMime: req?.file?.mimetype || null,
    normalizedBody,
  });
};

/* =========================
  CREATE PASTOR
========================= */
export const createPastor = async (req, res) => {
  let uploadedImage = null;
  let uploadedNew = false;

  try {
    const body = normalizeBody(req);

    logPastorRequest("CREATE REQUEST", req, {
      ...body,
      image: body.image
        ? {
            url: body.image.url,
            public_id: body.image.public_id,
          }
        : null,
    });

    if (!body.name || body.joinedYear === undefined || body.joinedYear === null) {
      return res.status(400).json({
        success: false,
        message: "Invalid pastor payload",
      });
    }

    const built = await buildImageFromRequest({
      req,
      existingPastor: null,
      body,
    });
    const image = built.image;
    uploadedImage = built.image;
    uploadedNew = built.uploadedNew;

    const pastorPayload = {
      name: body.name,
      role: body.role,
      bio: body.bio,
      image: {
        url: image?.url || "",
        public_id: image?.public_id || "",
        originalUrl: image?.originalUrl || "",
        originalKey: image?.originalKey || "",
        optimizedUrl: image?.optimizedUrl || "",
        optimizedKey: image?.optimizedKey || "",
      },
      serviceHistory: body.serviceHistory,
      joinedYear: body.joinedYear,
      leftYear: body.leftYear,
      education: Array.isArray(body.education) ? body.education : [],
      church: body.church,
      email: body.email,
      number: body.number,
      active: body.active ?? true,
      isCurrent: body.isCurrent,
    };

    console.log("[PASTOR] CREATE PAYLOAD", pastorPayload);

    const pastor = await Pastor.create(pastorPayload);
    
    clearPastorCaches();

    return res.status(201).json({
      success: true,
      message: "Pastor created successfully",
      pastor,
    });
  } catch (err) {
    // Rollback newly uploaded R2 image if DB save fails
    if (uploadedNew && uploadedImage) {
      await cleanupPastorImageStorage(uploadedImage).catch((e) =>
        console.warn("Rollback cleanup warning:", e.message)
      );
    }
    console.error("[PASTOR] CREATE ERROR:", err);
    return safeErrorResponse(res, err, "Failed to create pastor");
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (e) { console.error(e); }
    }
  }
};

/* =========================
  GET ALL PASTORS
========================= */
export const getAllPastors = async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    const pastors = await Pastor.find()
      .select('name role bio image joinedYear leftYear serviceHistory education church email number active isCurrent createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      pastors: formatPastors(pastors),
    });
  } catch (err) {
    console.error("GET ALL PASTORS ERROR:", err);
    return res.status(500).json({
      success: false,
      pastors: [],
      message: err.message,
    });
  }
};

/* =========================
  PUBLIC PASTORS
========================= */
export const getPublicPastors = async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    const cachedData = getCached(CACHE_KEY);
    if (cachedData) {
      return res.json({ success: true, pastors: cachedData });
    }

    const pastors = await Pastor.find({
      $or: [{ active: true }, { active: { $exists: false } }],
    })
    .select('name role bio image joinedYear leftYear serviceHistory education church email number isCurrent')
    .sort({ joinedYear: -1 })
    .lean();
    
    const formattedPastors = formatPastors(pastors);

    setCached(CACHE_KEY, formattedPastors, 60);

    return res.json({
      success: true,
      pastors: formattedPastors,
    });
  } catch (err) {
    console.error("PUBLIC PASTORS ERROR:", err);
    return res.status(500).json({
      success: false,
      pastors: [],
      message: err.message,
    });
  }
};

/* =========================
  SEARCH PASTORS
========================= */
export const searchPastors = async (req, res) => {
  try {
    const { name = "" } = req.query;

    const pastors = await Pastor.find({
      name: { $regex: name, $options: "i" },
    }).lean();

    return res.json({
      success: true,
      pastors: formatPastors(pastors),
    });
  } catch (err) {
    console.error("SEARCH ERROR:", err);
    return res.status(500).json({
      success: false,
      pastors: [],
      message: err.message,
    });
  }
};

/* =========================
  UPDATE PASTOR
========================= */
export const updatePastor = async (req, res) => {
  let uploadedImage = null;
  let uploadedNew = false;

  try {
    const body = normalizeBody(req);
    const pastor = await Pastor.findById(req.params.id);

    if (!pastor) {
      return res.status(404).json({
        success: false,
        message: "Pastor not found",
      });
    }

    const previousImage = pastor.image?.toObject ? pastor.image.toObject() : pastor.image;
    const previousPhoto = pastor.photo || "";

    logPastorRequest("UPDATE REQUEST", req, {
      ...body,
      image: body.image
        ? {
            url: body.image.url,
            public_id: body.image.public_id,
          }
        : null,
    });

    const built = await buildImageFromRequest({
      req,
      existingPastor: pastor,
      body,
    });
    const image = built.image;
    uploadedImage = built.image;
    uploadedNew = built.uploadedNew;

    const imageChanged =
      uploadedNew ||
      body.image === null ||
      (image?.url || "") !== (previousImage?.url || "") ||
      (image?.public_id || "") !== (previousImage?.public_id || "") ||
      Boolean(previousPhoto && !(image?.url));

    const updatePayload = {
      ...(body.name ? { name: body.name } : {}),
      ...(body.role ? { role: body.role } : {}),
      ...(body.bio !== undefined ? { bio: body.bio } : {}),
      ...(body.serviceHistory !== undefined ? { serviceHistory: body.serviceHistory } : {}),
      ...(body.joinedYear !== undefined ? { joinedYear: body.joinedYear } : {}),
      ...(body.leftYear !== undefined ? { leftYear: body.leftYear } : {}),
      ...(Array.isArray(body.education) ? { education: body.education } : {}),
      ...(body.church !== undefined ? { church: body.church } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.number !== undefined ? { number: body.number } : {}),
      ...(body.active !== undefined ? { active: body.active } : {}),
      ...(body.isCurrent !== undefined ? { isCurrent: body.isCurrent } : {}),
      ...(imageChanged && previousPhoto ? { photo: "" } : {}),
      image: {
        url: image?.url || "",
        public_id: image?.public_id || "",
        originalUrl: image?.originalUrl || "",
        originalKey: image?.originalKey || "",
        optimizedUrl: image?.optimizedUrl || "",
        optimizedKey: image?.optimizedKey || "",
      },
    };

    console.log("[PASTOR] UPDATE PAYLOAD", updatePayload);

    const updated = await Pastor.findByIdAndUpdate(req.params.id, updatePayload, {
      returnDocument: 'after',
      runValidators: true,
    });

    // Only delete old R2 objects AFTER the new upload and DB update have succeeded
    if (imageChanged && (previousImage || previousPhoto)) {
      await cleanupPastorImageStorage(previousImage, updated.image, previousPhoto);
    }

    clearPastorCaches();

    return res.status(200).json({
      success: true,
      message: "Pastor updated successfully",
      pastor: updated,
    });
  } catch (err) {
    // If a new file was uploaded during this failed request, remove the orphaned new upload and keep old intact
    if (uploadedNew && uploadedImage) {
      await cleanupPastorImageStorage(uploadedImage).catch((e) =>
        console.warn("Update rollback cleanup warning:", e.message)
      );
    }
    console.error("[PASTOR] UPDATE ERROR:", err);
    return safeErrorResponse(res, err, "Failed to update pastor");
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (e) { console.error(e); }
    }
  }
};

/* =========================
  DELETE PASTOR
========================= */
export const deletePastor = async (req, res) => {
  try {
    const pastor = await Pastor.findById(req.params.id);

    if (!pastor) {
      return res.status(404).json({
        success: false,
        message: "Pastor not found",
      });
    }

    const imageToDelete = pastor.image?.toObject ? pastor.image.toObject() : pastor.image;
    const legacyPhoto = pastor.photo || "";

    await Pastor.deleteOne({ _id: req.params.id });

    // Clean up both original & optimized R2 objects (or legacy Cloudinary) after DB removal succeeds
    if (imageToDelete || legacyPhoto) {
      await cleanupPastorImageStorage(imageToDelete, null, legacyPhoto);
    }

    clearPastorCaches();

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

/* =========================
  EXPORT PASTORS (EXCEL)
========================= */
export const exportPastors = async (req, res) => {
  try {
    const pastors = await Pastor.find().sort({ createdAt: -1 });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Pastors");

    sheet.columns = [
      { header: "Name", key: "name", width: 25 },
      { header: "Role / Position", key: "role", width: 25 },
      { header: "Phone", key: "number", width: 20 },
      { header: "Email", key: "email", width: 30 },
      { header: "Address", key: "church", width: 40 },
      { header: "Biography", key: "bio", width: 50 },
      { header: "Created Date", key: "createdAt", width: 15 },
      { header: "Updated Date", key: "updatedAt", width: 15 },
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF54091B" } };
    sheet.getRow(1).alignment = { vertical: "middle", horizontal: "center" };
    sheet.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }];

    pastors.forEach((p) => {
      sheet.addRow({
        name: p.name,
        role: p.role,
        number: p.number || p.phone || "N/A",
        email: p.email || "N/A",
        church: p.church || "N/A",
        bio: p.bio || "N/A",
        createdAt: p.createdAt ? p.createdAt.toISOString().split("T")[0] : "N/A",
        updatedAt: p.updatedAt ? p.updatedAt.toISOString().split("T")[0] : "N/A",
      });
    });

    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" },
        };
      });
    });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="Pastors_${new Date().toISOString().split("T")[0]}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("EXPORT ERROR:", err);
    res.status(500).json({ success: false, message: "Export failed" });
  }
};

