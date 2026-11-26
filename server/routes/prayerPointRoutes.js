import express from "express";
import auth from "../middleware/auth.js";
import {
  getPublicPrayerPoints,
  getAdminPrayerPoints,
  createPrayerPoint,
  updatePrayerPoint,
  deletePrayerPoint,
  togglePrayerPointStatus,
  approvePrayerPoint,
  triggerRefresh,
  getSettings,
  updateSettings,
} from "../controllers/prayerPointController.js";

const router = express.Router();

/* =========================
   PUBLIC ROUTES
========================= */
// GET /api/prayer-points (Active prayer points ordered TN -> India -> Global)
router.get("/", getPublicPrayerPoints);

/* =========================
   ADMIN ROUTES (Protected)
========================= */
// GET all prayer points with filters & stats
router.get("/admin/all", auth, getAdminPrayerPoints);

// POST new admin prayer point
router.post("/admin", auth, createPrayerPoint);

// PUT update existing prayer point
router.put("/admin/:id", auth, updatePrayerPoint);

// DELETE remove prayer point
router.delete("/admin/:id", auth, deletePrayerPoint);

// PATCH quick toggle status (active / draft)
router.patch("/admin/:id/status", auth, togglePrayerPointStatus);

// PATCH approve / reject automatic or pending prayer point
router.patch("/admin/:id/approve", auth, approvePrayerPoint);

// POST manually trigger daily refresh
router.post("/admin/refresh", auth, triggerRefresh);

// GET / PATCH fallback settings
router.get("/admin/settings", auth, getSettings);
router.patch("/admin/settings", auth, updateSettings);

export default router;
