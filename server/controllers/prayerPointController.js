import PrayerPoint from "../models/PrayerPoint.js";
import PrayerPointSettings from "../models/PrayerPointSettings.js";
import {
  getActivePrayerPoints,
  refreshDailyPrayerPoints,
  getPrayerPointSettings,
} from "../services/prayerPointService.js";

export const VALID_CATEGORIES = ["Church", "Tamil Nadu", "India", "Global"];

export const normalizeCategory = (cat) => {
  if (!cat || typeof cat !== "string") return null;
  const trimmed = cat.trim();
  const matched = VALID_CATEGORIES.find(
    (c) => c.toLowerCase() === trimmed.toLowerCase()
  );
  return matched || null;
};

/**
 * Public Endpoint: GET /api/prayer-points
 * Returns active prayer points in exact order: 1. Tamil Nadu, 2. India, 3. Global
 */
export const getPublicPrayerPoints = async (req, res) => {
  try {
    const data = await getActivePrayerPoints();
    return res.status(200).json({
      success: true,
      count: data.totalCount,
      data: data.prayerPoints,
      categories: data.categories,
      timestamp: data.timestamp,
    });
  } catch (err) {
    console.error("Error in getPublicPrayerPoints:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve prayer points",
      data: [],
      categories: {},
    });
  }
};

/**
 * Admin Endpoint: GET /api/prayer-points/admin/all
 * List all prayer points with filters
 */
export const getAdminPrayerPoints = async (req, res) => {
  try {
    const { category, status, sourceType, search } = req.query;

    const filter = {};

    if (category && category !== "All") {
      const normCat = normalizeCategory(category);
      filter.category = normCat || category;
    }

    if (status && status !== "All") {
      filter.status = status;
    }

    if (sourceType && sourceType !== "All") {
      filter.sourceType = sourceType;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { title: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } },
      ];
    }

    const items = await PrayerPoint.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    // Stats count
    const stats = {
      total: items.length,
      active: items.filter((i) => i.status === "active").length,
      draft: items.filter((i) => i.status === "draft").length,
      expired: items.filter((i) => i.status === "expired").length,
      church: items.filter((i) => i.category === "Church").length,
      tamilNadu: items.filter((i) => i.category === "Tamil Nadu").length,
      india: items.filter((i) => i.category === "India").length,
      global: items.filter((i) => i.category === "Global").length,
      adminCount: items.filter((i) => i.sourceType === "admin").length,
      automaticCount: items.filter((i) => i.sourceType === "automatic").length,
    };

    return res.status(200).json({
      success: true,
      count: items.length,
      stats,
      data: items,
    });
  } catch (err) {
    console.error("Error in getAdminPrayerPoints:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin prayer points",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: POST /api/prayer-points/admin
 * Create a new admin-managed prayer point
 */
export const createPrayerPoint = async (req, res) => {
  try {
    const {
      title,
      titleTa,
      description,
      descriptionTa,
      category,
      sourceUrl,
      startDate,
      expiryDate,
      status,
      isPinned,
      priority,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: "Title is required" });
    }

    if (!description || !description.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Description is required" });
    }

    const validCategory = normalizeCategory(category);
    if (!validCategory) {
      return res.status(400).json({
        success: false,
        message: `Invalid category: '${category}'. Must be one of: ${VALID_CATEGORIES.join(", ")}`,
      });
    }

    const newPoint = await PrayerPoint.create({
      title: title.trim(),
      titleTa: titleTa ? titleTa.trim() : "",
      description: description.trim(),
      descriptionTa: descriptionTa ? descriptionTa.trim() : "",
      category: validCategory,
      sourceType: "admin",
      sourceUrl: sourceUrl ? sourceUrl.trim() : "",
      startDate: startDate ? new Date(startDate) : new Date(),
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      status: status || "active",
      isPinned: Boolean(isPinned),
      priority: Number(priority) || 0,
    });

    return res.status(201).json({
      success: true,
      message: "Prayer point created successfully",
      data: newPoint,
    });
  } catch (err) {
    console.error("Error creating prayer point:", err);
    if (err.name === "ValidationError") {
      const messages = Object.values(err.errors || {}).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages.join(", ") || "Validation Error",
        errors: messages,
      });
    }
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to create prayer point",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: PUT /api/prayer-points/admin/:id
 * Update an existing prayer point
 */
export const updatePrayerPoint = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      titleTa,
      description,
      descriptionTa,
      category,
      sourceUrl,
      startDate,
      expiryDate,
      status,
      isPinned,
      priority,
    } = req.body;

    const point = await PrayerPoint.findById(id);
    if (!point) {
      return res
        .status(404)
        .json({ success: false, message: "Prayer point not found" });
    }

    if (title !== undefined) point.title = title.trim();
    if (titleTa !== undefined) point.titleTa = titleTa.trim();
    if (description !== undefined) point.description = description.trim();
    if (descriptionTa !== undefined) point.descriptionTa = descriptionTa.trim();
    if (category !== undefined) {
      const validCategory = normalizeCategory(category);
      if (!validCategory) {
        return res
          .status(400)
          .json({ success: false, message: `Invalid category: '${category}'. Must be one of: ${VALID_CATEGORIES.join(", ")}` });
      }
      point.category = validCategory;
    }
    if (sourceUrl !== undefined) point.sourceUrl = sourceUrl.trim();
    if (startDate !== undefined)
      point.startDate = startDate ? new Date(startDate) : new Date();
    if (expiryDate !== undefined)
      point.expiryDate = expiryDate ? new Date(expiryDate) : null;
    if (status !== undefined) point.status = status;
    if (isPinned !== undefined) point.isPinned = Boolean(isPinned);
    if (priority !== undefined) point.priority = Number(priority) || 0;

    await point.save();

    return res.status(200).json({
      success: true,
      message: "Prayer point updated successfully",
      data: point,
    });
  } catch (err) {
    console.error("Error updating prayer point:", err);
    if (err.name === "ValidationError") {
      const messages = Object.values(err.errors || {}).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages.join(", ") || "Validation Error",
        errors: messages,
      });
    }
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update prayer point",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: DELETE /api/prayer-points/admin/:id
 * Delete a prayer point
 */
export const deletePrayerPoint = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await PrayerPoint.findByIdAndDelete(id);
    if (!deleted) {
      return res
        .status(404)
        .json({ success: false, message: "Prayer point not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Prayer point deleted successfully",
      data: deleted,
    });
  } catch (err) {
    console.error("Error deleting prayer point:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to delete prayer point",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: PATCH /api/prayer-points/admin/:id/status
 * Toggle status
 */
export const togglePrayerPointStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const point = await PrayerPoint.findById(id);
    if (!point) {
      return res
        .status(404)
        .json({ success: false, message: "Prayer point not found" });
    }

    point.status = status || (point.status === "active" ? "draft" : "active");
    await point.save();

    return res.status(200).json({
      success: true,
      message: `Status updated to ${point.status}`,
      data: point,
    });
  } catch (err) {
    console.error("Error toggling status:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update status",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: PATCH /api/prayer-points/admin/:id/approve
 * Approve or reject automatic/pending suggestions
 */
export const approvePrayerPoint = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // "approve" or "reject"

    const point = await PrayerPoint.findById(id);
    if (!point) {
      return res
        .status(404)
        .json({ success: false, message: "Prayer point not found" });
    }

    if (action === "approve") {
      point.status = "active";
    } else if (action === "reject") {
      point.status = "rejected";
    } else {
      return res
        .status(400)
        .json({ success: false, message: "Action must be 'approve' or 'reject'" });
    }

    await point.save();

    return res.status(200).json({
      success: true,
      message: `Prayer point ${action}d successfully`,
      data: point,
    });
  } catch (err) {
    console.error("Error approving prayer point:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update approval status",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: POST /api/prayer-points/admin/refresh
 * Manually trigger daily refresh
 */
export const triggerRefresh = async (req, res) => {
  try {
    const result = await refreshDailyPrayerPoints();
    return res.status(200).json({
      success: true,
      message: "Daily refresh triggered successfully",
      result,
    });
  } catch (err) {
    console.error("Error in triggerRefresh:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to trigger refresh",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: GET /api/prayer-points/admin/settings
 */
export const getSettings = async (req, res) => {
  try {
    const settings = await getPrayerPointSettings();
    return res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to get settings",
      error: err.message,
    });
  }
};

/**
 * Admin Endpoint: PATCH /api/prayer-points/admin/settings
 */
export const updateSettings = async (req, res) => {
  try {
    const { automaticFallbackEnabled, categoryFallback } = req.body;

    const update = {};
    if (automaticFallbackEnabled !== undefined) {
      update.automaticFallbackEnabled = Boolean(automaticFallbackEnabled);
    }
    if (categoryFallback !== undefined) {
      update.categoryFallback = categoryFallback;
    }

    const settings = await PrayerPointSettings.findOneAndUpdate(
      { key: "default" },
      { $set: update },
      { new: true, upsert: true }
    );

    return res.status(200).json({
      success: true,
      message: "Settings updated successfully",
      data: settings,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to update settings",
      error: err.message,
    });
  }
};
