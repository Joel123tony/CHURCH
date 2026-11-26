import Celebration from "../models/Celebration.js";
import ExcelJS from "exceljs";

/**
 * Helper to get current day and month in Asia/Kolkata timezone
 */
export const getKolkataToday = () => {
  const kolkataFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = kolkataFormatter.formatToParts(new Date());
  const todayDay = parseInt(parts.find((p) => p.type === "day").value, 10);
  const todayMonth = parseInt(parts.find((p) => p.type === "month").value, 10);
  const todayYear = parseInt(parts.find((p) => p.type === "year").value, 10);
  return { day: todayDay, month: todayMonth, year: todayYear };
};

/**
 * Helper to process celebration date, day, month, year, and includeYear preference.
 * - When includeYear is false: day & month are required, year is null (anchored to 2004 leap year for valid UTC Date).
 * - When includeYear is true: day & month are required, year is optional (saved if provided, or null if omitted).
 * - Celebrations ALWAYS recur annually strictly on (month, day).
 */
export const processCelebrationDate = ({ date, day, month, year, includeYear }) => {
  let finalDay = null;
  let finalMonth = null;
  let finalYear = null;
  const finalIncludeYear = Boolean(includeYear);

  // If day and month are explicitly provided as numbers or numeric strings
  if (
    day !== undefined &&
    day !== null &&
    String(day).trim() !== "" &&
    month !== undefined &&
    month !== null &&
    String(month).trim() !== ""
  ) {
    finalDay = Number(day);
    finalMonth = Number(month);
    if (finalIncludeYear && year !== undefined && year !== null && String(year).trim() !== "") {
      const y = Number(year);
      if (!Number.isNaN(y) && y >= 1900 && y <= 2100) {
        finalYear = y;
      }
    }
  } else if (date) {
    const dateStr = String(date).split("T")[0].trim();
    const parts = dateStr.split("-").map(Number);
    if (parts.length >= 3) {
      finalYear =
        finalIncludeYear && parts[0] > 1900 && parts[0] !== 2004
          ? parts[0]
          : finalIncludeYear && year
          ? Number(year)
          : null;
      finalMonth = parts[1];
      finalDay = parts[2];
    }
  }

  if (
    !finalDay ||
    !finalMonth ||
    Number.isNaN(finalDay) ||
    Number.isNaN(finalMonth) ||
    finalMonth < 1 ||
    finalMonth > 12 ||
    finalDay < 1 ||
    finalDay > 31
  ) {
    return null;
  }

  // Validate day bounds for month
  const maxDays = [4, 6, 9, 11].includes(finalMonth)
    ? 30
    : finalMonth === 2
    ? 29 // Allow 29 for general recurring leap birthdays
    : 31;

  if (finalDay > maxDays) {
    return null;
  }

  // Anchor date at UTC 12:00:00 to prevent timezone drift across regions
  const anchorYear = finalYear || 2004;
  const utcDate = new Date(Date.UTC(anchorYear, finalMonth - 1, finalDay, 12, 0, 0));

  return {
    date: utcDate,
    day: finalDay,
    month: finalMonth,
    year: finalYear,
    includeYear: finalIncludeYear,
  };
};

/**
 * Public: Get today's celebrations (Asia/Kolkata)
 * Sanitized: strictly NO birth year, age, or phone numbers exposed
 * GET /api/celebrations/today
 */
export const getTodayCelebrations = async (req, res) => {
  try {
    const { day, month } = getKolkataToday();

    const celebrations = await Celebration.find({
      month,
      day,
      isActive: true,
    })
      .select("_id type name husbandName wifeName customMessage day month")
      .sort({ type: 1, name: 1 })
      .lean();

    return res.json({
      success: true,
      count: celebrations.length,
      data: celebrations,
      date: { day, month },
    });
  } catch (err) {
    console.error("Error fetching today celebrations:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch today's celebrations",
    });
  }
};

/**
 * Admin: Get all celebrations with optional search/filter and statistics
 * GET /api/celebrations
 */
export const getAllCelebrations = async (req, res) => {
  try {
    const { type, search, month } = req.query;
    const filter = {};

    if (type && ["birthday", "anniversary"].includes(type)) {
      filter.type = type;
    }

    if (month && !Number.isNaN(Number(month))) {
      filter.month = Number(month);
    }

    if (search && search.trim()) {
      const regex = { $regex: search.trim(), $options: "i" };
      filter.$or = [
        { name: regex },
        { husbandName: regex },
        { wifeName: regex },
        { customMessage: regex },
      ];
    }

    const celebrations = await Celebration.find(filter)
      .sort({ month: 1, day: 1, name: 1 })
      .lean();

    const [totalBirthdays, totalAnniversaries] = await Promise.all([
      Celebration.countDocuments({ type: "birthday" }),
      Celebration.countDocuments({ type: "anniversary" }),
    ]);

    return res.json({
      success: true,
      count: celebrations.length,
      stats: {
        total: totalBirthdays + totalAnniversaries,
        birthdays: totalBirthdays,
        anniversaries: totalAnniversaries,
      },
      data: celebrations,
    });
  } catch (err) {
    console.error("Error fetching celebrations:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch celebrations",
    });
  }
};

/**
 * Admin: Create a new celebration
 * POST /api/celebrations
 */
export const createCelebration = async (req, res) => {
  try {
    const {
      type,
      name,
      husbandName,
      wifeName,
      date,
      day,
      month,
      year,
      includeYear,
      customMessage,
      isActive,
    } = req.body;

    if (!type || !["birthday", "anniversary"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Valid celebration type ('birthday' or 'anniversary') is required",
      });
    }

    let finalName = "";
    let cleanHusband = "";
    let cleanWife = "";

    if (type === "birthday") {
      if (!name || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Member name is required",
        });
      }
      finalName = name.trim();
    } else {
      cleanHusband = (husbandName || "").trim().replace(/^mr\.?\s+/i, "");
      cleanWife = (wifeName || "").trim().replace(/^(mrs|ms)\.?\s+/i, "");

      // Fallback: parse if single combined name string was passed
      if ((!cleanHusband || !cleanWife) && name && name.trim()) {
        const parts = name.split(/\s*&\s*|\s+and\s+/i);
        if (parts.length === 2) {
          cleanHusband = cleanHusband || parts[0].trim().replace(/^mr\.?\s+/i, "");
          cleanWife = cleanWife || parts[1].trim().replace(/^(mrs|ms)\.?\s+/i, "");
        }
      }

      if (!cleanHusband) {
        return res.status(400).json({
          success: false,
          message: "Husband's name is required",
        });
      }
      if (!cleanWife) {
        return res.status(400).json({
          success: false,
          message: "Wife's name is required",
        });
      }

      finalName = `Mr. ${cleanHusband} & Mrs. ${cleanWife}`;
    }

    const parsed = processCelebrationDate({ date, day, month, year, includeYear });
    if (!parsed) {
      return res.status(400).json({
        success: false,
        message: "Valid celebration day and month are required",
      });
    }

    const celebration = new Celebration({
      type,
      name: finalName,
      husbandName: type === "anniversary" ? cleanHusband : "",
      wifeName: type === "anniversary" ? cleanWife : "",
      date: parsed.date,
      day: parsed.day,
      month: parsed.month,
      year: parsed.year,
      includeYear: parsed.includeYear,
      customMessage: customMessage ? String(customMessage).trim() : "",
      isActive: isActive !== false,
    });

    await celebration.save();

    return res.status(201).json({
      success: true,
      message: `${type === "birthday" ? "Birthday" : "Anniversary"} greeting created successfully`,
      data: celebration,
    });
  } catch (err) {
    console.error("Error creating celebration:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to create celebration",
    });
  }
};

/**
 * Admin: Update a celebration
 * PUT /api/celebrations/:id
 */
export const updateCelebration = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      type,
      name,
      husbandName,
      wifeName,
      date,
      day,
      month,
      year,
      includeYear,
      customMessage,
      isActive,
    } = req.body;

    const celebration = await Celebration.findById(id);
    if (!celebration) {
      return res.status(404).json({
        success: false,
        message: "Celebration record not found",
      });
    }

    // Direct status toggle check (when only isActive is provided)
    if (isActive !== undefined && Object.keys(req.body).length === 1) {
      celebration.isActive = Boolean(isActive);
      await celebration.save();
      return res.json({
        success: true,
        message: `Celebration marked as ${celebration.isActive ? "Active" : "Inactive"}`,
        data: celebration,
      });
    }

    const targetType = type || celebration.type;
    if (!["birthday", "anniversary"].includes(targetType)) {
      return res.status(400).json({
        success: false,
        message: "Valid celebration type ('birthday' or 'anniversary') is required",
      });
    }
    celebration.type = targetType;

    if (targetType === "birthday") {
      if (name !== undefined) {
        if (!name.trim()) {
          return res.status(400).json({
            success: false,
            message: "Member name is required",
          });
        }
        celebration.name = name.trim();
      }
      celebration.husbandName = "";
      celebration.wifeName = "";
    } else {
      let cleanHusband =
        husbandName !== undefined
          ? husbandName.trim().replace(/^mr\.?\s+/i, "")
          : celebration.husbandName || "";
      let cleanWife =
        wifeName !== undefined
          ? wifeName.trim().replace(/^(mrs|ms)\.?\s+/i, "")
          : celebration.wifeName || "";

      // Fallback: parse if name was supplied
      if ((!cleanHusband || !cleanWife) && name && name.trim()) {
        const parts = name.split(/\s*&\s*|\s+and\s+/i);
        if (parts.length === 2) {
          cleanHusband = cleanHusband || parts[0].trim().replace(/^mr\.?\s+/i, "");
          cleanWife = cleanWife || parts[1].trim().replace(/^(mrs|ms)\.?\s+/i, "");
        }
      }

      if (husbandName !== undefined && !cleanHusband) {
        return res.status(400).json({
          success: false,
          message: "Husband's name is required",
        });
      }
      if (wifeName !== undefined && !cleanWife) {
        return res.status(400).json({
          success: false,
          message: "Wife's name is required",
        });
      }

      if (cleanHusband && cleanWife) {
        celebration.husbandName = cleanHusband;
        celebration.wifeName = cleanWife;
        celebration.name = `Mr. ${cleanHusband} & Mrs. ${cleanWife}`;
      } else if (name !== undefined && name.trim()) {
        celebration.name = name.trim();
      }
    }

    if (
      date !== undefined ||
      day !== undefined ||
      month !== undefined ||
      year !== undefined ||
      includeYear !== undefined
    ) {
      const parsed = processCelebrationDate({
        date: date !== undefined ? date : celebration.date,
        day: day !== undefined ? day : celebration.day,
        month: month !== undefined ? month : celebration.month,
        year: year !== undefined ? year : celebration.year,
        includeYear: includeYear !== undefined ? includeYear : celebration.includeYear,
      });
      if (!parsed) {
        return res.status(400).json({
          success: false,
          message: "Valid celebration day and month are required",
        });
      }
      celebration.date = parsed.date;
      celebration.day = parsed.day;
      celebration.month = parsed.month;
      celebration.year = parsed.year;
      celebration.includeYear = parsed.includeYear;
    }

    if (customMessage !== undefined) {
      celebration.customMessage = String(customMessage).trim();
    }

    if (isActive !== undefined) {
      celebration.isActive = Boolean(isActive);
    }

    await celebration.save();

    return res.json({
      success: true,
      message: "Celebration updated successfully",
      data: celebration,
    });
  } catch (err) {
    console.error("Error updating celebration:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update celebration",
    });
  }
};

/**
 * Admin: Delete a celebration
 * DELETE /api/celebrations/:id
 */
export const deleteCelebration = async (req, res) => {
  try {
    const { id } = req.params;
    const celebration = await Celebration.findByIdAndDelete(id);

    if (!celebration) {
      return res.status(404).json({
        success: false,
        message: "Celebration record not found",
      });
    }

    return res.json({
      success: true,
      message: "Celebration deleted successfully",
      data: { id },
    });
  } catch (err) {
    console.error("Error deleting celebration:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to delete celebration",
    });
  }
};

/**
 * Admin: Export Member Celebrations to Excel (.xlsx)
 * GET /api/celebrations/export
 * Query params:
 *   - filtered: "true" to respect current filter/search
 *   - type: "birthday" | "anniversary"
 *   - month: number (1-12)
 *   - search: string
 */
export const exportCelebrations = async (req, res) => {
  try {
    const { type, search, month, filtered } = req.query;
    const filter = {};

    // Only apply filters if user explicitly requested filtered export
    if (filtered === "true" || filtered === true) {
      if (type && ["birthday", "anniversary"].includes(type)) {
        filter.type = type;
      }

      if (month && !Number.isNaN(Number(month))) {
        filter.month = Number(month);
      }

      if (search && search.trim()) {
        const regex = { $regex: search.trim(), $options: "i" };
        filter.$or = [
          { name: regex },
          { husbandName: regex },
          { wifeName: regex },
          { customMessage: regex },
        ];
      }
    }

    // Retrieve all records (both active and inactive) sorted by month and day
    const celebrations = await Celebration.find(filter)
      .sort({ month: 1, day: 1, name: 1 })
      .lean();

    if (!celebrations || celebrations.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No celebration records found to export.",
      });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Methodist Tamil Church Padikuppam";
    workbook.lastModifiedBy = "Admin";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Member Celebrations");

    sheet.columns = [
      { header: "Name", key: "name", width: 36 },
      { header: "Celebration Type", key: "type", width: 22 },
      { header: "Celebration Date (DD/MM)", key: "date", width: 26 },
      { header: "Status", key: "status", width: 16 },
    ];

    // Header styling matching church brand (#54091B)
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF54091B" } };
    sheet.getRow(1).alignment = { vertical: "middle", horizontal: "center" };
    sheet.getRow(1).height = 28;
    sheet.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }];

    celebrations.forEach((item) => {
      const isBirthday = item.type === "birthday";
      const isAnniversary = item.type === "anniversary";

      // Formatted Name:
      // Birthday: Member's name directly
      // Wedding Anniversary: Mr. [Husband Name] & Mrs. [Wife Name]
      let displayName = item.name ? String(item.name).trim() : "-";
      if (isAnniversary) {
        let hName = item.husbandName ? String(item.husbandName).trim() : "";
        let wName = item.wifeName ? String(item.wifeName).trim() : "";

        if ((!hName || !wName) && item.name) {
          const parts = item.name.split(/\s*&\s*|\s+and\s+/i);
          if (parts.length === 2) {
            hName = parts[0].replace(/^mr\.?\s+/i, "").trim();
            wName = parts[1].replace(/^(mrs|ms)\.?\s+/i, "").trim();
          } else {
            hName = item.name.replace(/^mr\.?\s+/i, "").trim();
          }
        }
        if (hName && wName) {
          displayName = `Mr. ${hName} & Mrs. ${wName}`;
        }
      }

      // DD/MM date format (no year)
      let ddMm = "-";
      if (item.day && item.month) {
        ddMm = `${String(item.day).padStart(2, "0")}/${String(item.month).padStart(2, "0")}`;
      } else if (item.date) {
        const parts = String(item.date).split("T")[0].split("-");
        if (parts.length === 3) {
          ddMm = `${parts[2].padStart(2, "0")}/${parts[1].padStart(2, "0")}`;
        }
      }

      const row = sheet.addRow({
        name: displayName,
        type: isBirthday ? "Birthday" : "Wedding",
        date: ddMm,
        status: item.isActive !== false ? "Active" : "Inactive",
      });

      // Explicitly set date cell format to text "@" so Excel preserves the DD/MM string
      const dateCell = row.getCell("date");
      dateCell.numFmt = "@";
    });

    // Formatting cell borders, row height, and zebra striping
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.height = 22;
        row.alignment = { vertical: "middle" };
        if (rowNumber % 2 === 0) {
          row.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFDF9F4" }, // subtle church cream
          };
        }
      }
      row.eachCell((cell, colNumber) => {
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
        // Alignment: Column 1 (Name) left with indent, Columns 2, 3, 4 centered
        if (rowNumber > 1) {
          if (colNumber === 1) {
            cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
          } else {
            cell.alignment = { vertical: "middle", horizontal: "center" };
          }
        }
      });
    });

    const currentYear = new Date().getFullYear();
    const filename = filtered === "true" || filtered === true
      ? `Member_Celebrations_Filtered_${currentYear}.xlsx`
      : `Member_Celebrations_${currentYear}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("Export celebrations error:", err);
    res.status(500).json({ success: false, message: "Failed to export celebrations" });
  }
};
