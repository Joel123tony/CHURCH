import mongoose from "mongoose";

const prayerPointSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
    },
    automaticFallbackEnabled: {
      type: Boolean,
      default: true,
    },
    categoryFallback: {
      tamilNadu: { type: Boolean, default: true },
      india: { type: Boolean, default: true },
      global: { type: Boolean, default: true },
    },
    lastRefreshedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const PrayerPointSettings = mongoose.model(
  "PrayerPointSettings",
  prayerPointSettingsSchema
);

export default PrayerPointSettings;
