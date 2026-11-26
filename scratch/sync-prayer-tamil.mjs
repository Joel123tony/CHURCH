import dotenv from "dotenv";
dotenv.config({ path: "./server/.env" });
import mongoose from "mongoose";
import { CURATED_FALLBACK_TOPICS } from "../server/services/prayerPointService.js";

async function sync() {
  await mongoose.connect(process.env.MONGO_URI);
  const PrayerPoint = mongoose.model("PrayerPoint", new mongoose.Schema({}, { strict: false }));

  let updatedCount = 0;
  for (const cat of Object.keys(CURATED_FALLBACK_TOPICS)) {
    for (const item of CURATED_FALLBACK_TOPICS[cat]) {
      const res = await PrayerPoint.updateOne(
        { title: item.title },
        { $set: { titleTa: item.titleTa, descriptionTa: item.descriptionTa } }
      );
      if (res.modifiedCount > 0) updatedCount++;
    }
  }
  console.log("Updated prayer points in DB with Tamil fields:", updatedCount);
  await mongoose.disconnect();
}

sync().catch(console.error);
