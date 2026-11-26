import mongoose from "mongoose";

const prayerPointSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    titleTa: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    descriptionTa: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      required: true,
      enum: {
        values: ["Church", "Tamil Nadu", "India", "Global"],
        message: "{VALUE} is not a valid category",
      },
      trim: true,
      set: (v) => {
        if (!v || typeof v !== "string") return v;
        const normalized = ["Church", "Tamil Nadu", "India", "Global"].find(
          (c) => c.toLowerCase() === v.trim().toLowerCase()
        );
        return normalized || v.trim();
      },
      index: true,
    },
    sourceType: {
      type: String,
      enum: ["admin", "automatic"],
      default: "admin",
      index: true,
    },
    sourceUrl: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["draft", "pending", "approved", "active", "rejected", "expired"],
      default: "active",
      index: true,
    },
    startDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    expiryDate: {
      type: Date,
      default: null,
      index: true,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    priority: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for high performance querying
prayerPointSchema.index({ category: 1, status: 1, sourceType: 1 });
prayerPointSchema.index({ status: 1, startDate: 1, expiryDate: 1 });
prayerPointSchema.index({ title: "text", description: "text" });

const PrayerPoint = mongoose.model("PrayerPoint", prayerPointSchema);

export default PrayerPoint;
