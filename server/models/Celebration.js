import mongoose from "mongoose";

const celebrationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["birthday", "anniversary"],
      required: [true, "Celebration type is required"],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 150,
    },
    husbandName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },
    wifeName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },
    // The date as selected by admin (stores ISO date, year is preserved for admin reference)
    date: {
      type: Date,
      required: [true, "Celebration date is required"],
    },
    // Recurring day (1-31) and month (1-12) calculated in Asia/Kolkata timezone
    day: {
      type: Number,
      required: true,
      min: 1,
      max: 31,
      index: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      index: true,
    },
    // Optional birth / wedding anniversary year (for historical reference)
    year: {
      type: Number,
      default: null,
    },
    // Admin toggle preference: whether year is included or excluded
    includeYear: {
      type: Boolean,
      default: false,
      index: true,
    },
    customMessage: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// High-speed compound index for today's celebrations query
celebrationSchema.index({ month: 1, day: 1, isActive: 1 });

const Celebration = mongoose.model("Celebration", celebrationSchema);
export default Celebration;
