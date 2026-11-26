import express from "express";
import auth from "../middleware/auth.js";
import {
  getTodayCelebrations,
  getAllCelebrations,
  exportCelebrations,
  createCelebration,
  updateCelebration,
  deleteCelebration,
} from "../controllers/celebrationController.js";

const router = express.Router();

/* =========================
   PUBLIC ROUTE
   Returns today's celebrations (Asia/Kolkata timezone)
   Sanitized: strictly NO birth year or private info
========================= */
router.get("/today", getTodayCelebrations);

/* =========================
   ADMIN ROUTES (Protected)
========================= */
router.get("/export", auth, exportCelebrations);
router.get("/", auth, getAllCelebrations);
router.post("/", auth, createCelebration);
router.put("/:id", auth, updateCelebration);
router.delete("/:id", auth, deleteCelebration);

export default router;
