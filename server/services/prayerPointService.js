import cron from "node-cron";
import PrayerPoint from "../models/PrayerPoint.js";
import PrayerPointSettings from "../models/PrayerPointSettings.js";

// Curated pool of verified, dignified community and humanitarian topics
export const CURATED_FALLBACK_TOPICS = {
  "Tamil Nadu": [
    {
      title: "Cauvery Delta Farmers & Agricultural Communities",
      titleTa: "காவிரி டெல்டா விவசாயிகள் மற்றும் விவசாய சமூகங்கள்",
      description:
        "Praying for favorable seasonal rains, agricultural water security, fair crop prices, and divine protection for farmers and their families across Thanjavur, Tiruvarur, and delta agricultural belts.",
      descriptionTa:
        "தஞ்சாவூர், திருவாரூர் உள்ளிட்ட காவிரி டெல்டா மாவட்டங்களில் போதிய பருவமழை பெய்யவும், விவசாய நீர்ப் பாதுகாப்பு கிடைக்கவும், விளைபொருட்களுக்கு நியாயமான விலை கிடைக்கவும், விவசாய குடும்பங்களுக்கு தேவனுடைய பாதுகாப்பு உண்டாகவும் ஜெபிக்கிறோம்.",
      category: "Tamil Nadu",
      sourceType: "automatic",
      sourceUrl: "https://www.tndalg.tn.gov.in/",
      status: "active",
      priority: 10,
    },
    {
      title: "Students, Rural Education & Youth Guidance",
      titleTa: "மாணவர்கள், கிராமப்புற கல்வி மற்றும் இளைஞர் நல்வழி",
      description:
        "Uplifting school and college students across Tamil Nadu preparing for academic and competitive exams. Praying for peace of mind, equal educational resources in rural areas, and positive career guidance.",
      descriptionTa:
        "தமிழ்நாடு முழுவதும் பள்ளி, கல்லூரி மற்றும் போட்டித் தேர்வுகளுக்குத் தயாராகும் மாணவர்களுக்கு மன அமைதியும், கிராமப்புற மாணவர்களுக்கு சமமான கல்வி வாய்ப்புகளும், சரியான எதிர்கால வழிகாட்டுதலும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "Tamil Nadu",
      sourceType: "automatic",
      sourceUrl: "https://tnschools.gov.in/",
      status: "active",
      priority: 8,
    },
    {
      title: "Public Healthcare Services & Hospital Patients",
      titleTa: "பொது சுகாதார சேவைகள் மற்றும் மருத்துவமனை நோயாளிகள்",
      description:
        "Praying for dedicated doctors, nurses, and medical staff serving in government hospitals across Chennai and Tamil Nadu districts, and for healing, strength, and comfort for underprivileged patients.",
      descriptionTa:
        "சென்னை மற்றும் தமிழக மாவட்டங்களில் உள்ள அரசு மருத்துவமனைகளில் அர்ப்பணிப்புடன் சேவை செய்யும் மருத்துவர்கள், செவிலியர்கள் மற்றும் ஊழியர்களுக்காகவும், சிகிச்சை பெறும் ஏழை எளிய நோயாளிகளுக்கு பூரண சுகமும் ஆறுதலும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "Tamil Nadu",
      sourceType: "automatic",
      sourceUrl: "https://health.tn.gov.in/",
      status: "active",
      priority: 6,
    },
    {
      title: "Coastal Fishermen Safety & Monsoon Protection",
      titleTa: "கடலோர மீனவர்களின் பாதுகாப்பு மற்றும் பருவமழை பாதுகாப்பு",
      description:
        "Praying for the physical safety, livelihood stability, and protection of coastal fishing families along the Tamil Nadu coastline during rough maritime conditions and seasonal weather changes.",
      descriptionTa:
        "கடல் கொந்தளிப்பு மற்றும் பருவமழை காலங்களில் கடலுக்குச் செல்லும் தமிழக கடலோர மீனவ குடும்பங்களின் உடல் பாதுகாப்பு, வாழ்வாதார ஸ்திரத்தன்மை மற்றும் பாதுகாப்பிற்காக ஜெபிக்கிறோம்.",
      category: "Tamil Nadu",
      sourceType: "automatic",
      sourceUrl: "https://fisheries.tn.gov.in/",
      status: "active",
      priority: 4,
    },
    {
      title: "Vulnerable Families & Senior Citizens in Need",
      titleTa: "முதியவர்கள், விதவைகள் மற்றும் ஆதரவற்ற குடும்பங்கள்",
      description:
        "Praying for God's provision, emotional comfort, and community care for vulnerable elderly citizens, widows, and families facing economic challenges in Chennai and suburban neighborhoods.",
      descriptionTa:
        "சென்னையிலும் புறநகர்ப் பகுதிகளிலும் பொருளாதார சவால்களைச் சந்திக்கும் முதியவர்கள், விதவைகள் மற்றும் ஆதரவற்ற குடும்பங்களுக்கு தேவனுடைய கிருபையும் பராமரிப்பும் சமூக ஆதரவும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "Tamil Nadu",
      sourceType: "automatic",
      sourceUrl: "",
      status: "active",
      priority: 2,
    },
  ],
  India: [
    {
      title: "Peace, Communal Harmony & National Unity",
      titleTa: "அமைதி, சமுதாய நல்லிணக்கம் மற்றும் தேசிய ஒற்றுமை",
      description:
        "Praying for lasting peace, mutual respect, and harmony among all cultural, linguistic, and religious communities across all Indian states and Union Territories.",
      descriptionTa:
        "இந்தியாவின் அனைத்து மாநிலங்கள் மற்றும் யூனியன் பிரதேசங்களில் வாழும் பல்வேறு கலாச்சார, மொழி மற்றும் மத சமூகங்களிடையே நீடித்த அமைதியும், பரஸ்பர மரியாதையும், ஒற்றுமையும் நிலவ ஜெபிக்கிறோம்.",
      category: "India",
      sourceType: "automatic",
      sourceUrl: "https://www.india.gov.in/",
      status: "active",
      priority: 10,
    },
    {
      title: "National Leadership & Ethical Governance",
      titleTa: "தேசத்தின் தலைவர்கள் மற்றும் நேர்மையான நிர்வாகம்",
      description:
        "Praying for wisdom, moral clarity, justice, and compassion for national and state leaders, lawmakers, and administrators as they make crucial decisions affecting the nation.",
      descriptionTa:
        "நம் தேசத்தை வழிநடத்தும் குடியரசுத் தலைவர், பிரதமர், முதலமைச்சர்கள் மற்றும் மக்கள் பிரதிநிதிகளுக்கு ஞானமும், நீதியும், இரக்கமும், மக்கள் நலன் சார்ந்த முடிவுகளை எடுக்கும் நல்மனமும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "India",
      sourceType: "automatic",
      sourceUrl: "https://www.india.gov.in/",
      status: "active",
      priority: 8,
    },
    {
      title: "Emergency First Responders & Disaster Preparedness",
      titleTa: "பேரிடர் மீட்புப் படையினர் மற்றும் அவசரக்கால பணியாளர்கள்",
      description:
        "Uplifting disaster response personnel (NDRF), fire fighters, paramedics, and volunteers working tirelessly to rescue and protect vulnerable communities during natural emergencies.",
      descriptionTa:
        "இயற்கை பேரிடர்கள் மற்றும் அவசர காலங்களில் உயிர்களைக் காக்க அயராது உழைக்கும் பேரிடர் மீட்புப் படையினர் (NDRF), தீயணைப்பு வீரர்கள், அவசர மருத்துவ ஊர்திப் பணியாளர்கள் மற்றும் தன்னார்வலர்களின் பாதுகாப்பிற்காக ஜெபிக்கிறோம்.",
      category: "India",
      sourceType: "automatic",
      sourceUrl: "https://ndma.gov.in/",
      status: "active",
      priority: 6,
    },
    {
      title: "Tribal Welfare & Remote Community Upliftment",
      titleTa: "பழங்குடியினர் நல்வாழ்வு மற்றும் தொலைதூர கிராம மேம்பாடு",
      description:
        "Praying for infrastructure development, clean water, healthcare access, and quality educational opportunities for indigenous and remote tribal communities across central and northeastern India.",
      descriptionTa:
        "மத்திய மற்றும் வடகிழக்கு இந்திய பழங்குடியின மக்களின் அடிப்படை கட்டமைப்பு, சுத்தமான குடிநீர், சுகாதார வசதிகள் மற்றும் தரமான கல்வி வாய்ப்புகளின் மேம்பாட்டிற்காக ஜெபிக்கிறோம்.",
      category: "India",
      sourceType: "automatic",
      sourceUrl: "https://tribal.nic.in/",
      status: "active",
      priority: 4,
    },
    {
      title: "Youth Employment & Mental Wellbeing",
      titleTa: "இளைஞர் வேலைவாய்ப்பு மற்றும் மனநல நல்வாழ்வு",
      description:
        "Praying for meaningful career opportunities, emotional resilience, and hope for young job seekers, daily laborers, and families building their future across our nation.",
      descriptionTa:
        "வேலை தேடும் இளைஞர்கள், அன்றாட கூலித் தொழிலாளர்கள் மற்றும் எதிர்காலத்தை நம்பிக்கையுடன் கட்டியெழுப்பும் குடும்பங்களுக்கு தகுந்த வேலைவாய்ப்புகளும், மன தைரியமும், நல்வாழ்வும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "India",
      sourceType: "automatic",
      sourceUrl: "",
      status: "active",
      priority: 2,
    },
  ],
  Global: [
    {
      title: "Humanitarian Relief in Conflict & Crisis Zones",
      titleTa: "போர் மற்றும் நெருக்கடி பகுதிகளில் மனிதாபிமான உதவி",
      description:
        "Praying for innocent civilian families, vulnerable children, and displaced refugees enduring conflict, violence, and severe humanitarian crises around the world.",
      descriptionTa:
        "உலகெங்கிலும் போர், வன்முறை மற்றும் கடுமையான நெருக்கடிகளால் பாதிக்கப்பட்டுள்ள அப்பாவிக் குடும்பங்கள், குழந்தைகள் மற்றும் இடம்பெயர்ந்த அகதிகளுக்கு பாதுகாப்பும், மனிதாபிமான உதவிகளும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "Global",
      sourceType: "automatic",
      sourceUrl: "https://www.unhcr.org/",
      status: "active",
      priority: 10,
    },
    {
      title: "International Peacemakers & Conflict De-escalation",
      titleTa: "சர்வதேச அமைதித் தூதர்கள் மற்றும் போர்த் தடுப்பு முயற்சிகள்",
      description:
        "Praying for diplomats, global leaders, and mediators striving for non-violence, humanitarian corridors, and lasting reconciliation among nations in turmoil.",
      descriptionTa:
        "நாடுகளிடையே அமைதியையும் நல்லிணக்கத்தையும் ஏற்படுத்தவும், போர்களைத் தடுத்து மனிதாபிமானப் பாதைகளை உருவாக்கவும் பாடுபடும் சர்வதேச அமைதித் தூதர்கள் மற்றும் தலைவர்களுக்காக ஜெபிக்கிறோம்.",
      category: "Global",
      sourceType: "automatic",
      sourceUrl: "https://www.un.org/",
      status: "active",
      priority: 8,
    },
    {
      title: "Persecuted Believers & Global Mission Outreach",
      titleTa: "துன்புறுத்தப்படும் விசுவாசிகள் மற்றும் உலகளாவிய சுவிசேஷ ஊழியம்",
      description:
        "Praying for courageous Christians and religious minorities facing intimidation, discrimination, or hardship because of their faith, that they may experience divine protection, boldness, and hope.",
      descriptionTa:
        "விசுவாசத்தின் நிமித்தம் சவால்களையும், துன்புறுத்தல்களையும் சந்திக்கும் கிறிஸ்தவர்கள் மற்றும் சிறுபான்மையினருக்கு தேவனுடைய விசேஷித்த பாதுகாப்பும், தைரியமும், ஆறுதலும் கிடைக்க ஜெபிக்கிறோம்.",
      category: "Global",
      sourceType: "automatic",
      sourceUrl: "https://www.opendoors.org/",
      status: "active",
      priority: 6,
    },
    {
      title: "Disaster Recovery & Humanitarian Aid Workers",
      titleTa: "பேரிடர் நிவாரணம் மற்றும் சர்வதேச உதவிப் பணியாளர்கள்",
      description:
        "Praying for global relief volunteers, Red Cross/Red Crescent workers, and medical personnel bringing critical food, clean water, and medicine to regions impacted by natural disasters.",
      descriptionTa:
        "இயற்கை பேரிடர்களால் பாதிக்கப்பட்ட பகுதிகளுக்கு உணவு, குடிநீர் மற்றும் மருத்துவ உதவிகளை கொண்டு சேர்க்கும் சர்வதேச செஞ்சிலுவை சங்கம் உள்ளிட்ட உதவிப் பணியாளர்களின் பாதுகாப்பிற்காக ஜெபிக்கிறோம்.",
      category: "Global",
      sourceType: "automatic",
      sourceUrl: "https://www.icrc.org/",
      status: "active",
      priority: 4,
    },
    {
      title: "Global Poverty Eradication & Food Security",
      titleTa: "உலகளாவிய வறுமை ஒழிப்பு மற்றும் உணவுப் பாதுகாப்பு",
      description:
        "Praying for sustainable agricultural solutions, ethical food distribution, and international cooperation to combat hunger and poverty in underdeveloped and developing countries.",
      descriptionTa:
        "வளரும் மற்றும் பின்தங்கிய நாடுகளில் நிலவும் பசி மற்றும் வறுமையை ஒழிக்கவும், நிலையான விவசாய வளர்ச்சி மற்றும் சமமான உணவு விநியோகம் உண்டாகவும் ஜெபிக்கிறோம்.",
      category: "Global",
      sourceType: "automatic",
      sourceUrl: "https://www.wfp.org/",
      status: "active",
      priority: 2,
    },
  ],
};

/**
 * Retrieve or initialize prayer points settings
 */
export async function getPrayerPointSettings() {
  try {
    let settings = await PrayerPointSettings.findOne({ key: "default" });
    if (!settings) {
      settings = await PrayerPointSettings.create({
        key: "default",
        automaticFallbackEnabled: true,
        categoryFallback: {
          tamilNadu: true,
          india: true,
          global: true,
        },
        lastRefreshedAt: new Date(),
      });
    }
    return settings;
  } catch (err) {
    console.error("Error reading PrayerPointSettings:", err);
    return {
      automaticFallbackEnabled: true,
      categoryFallback: { tamilNadu: true, india: true, global: true },
      lastRefreshedAt: new Date(),
    };
  }
}

/**
 * Seed or verify automatic fallback topics for each category
 */
export async function ensureSeedAutomaticTopics() {
  try {
    const categories = ["Tamil Nadu", "India", "Global"];
    for (const cat of categories) {
      const curatedList = CURATED_FALLBACK_TOPICS[cat] || [];
      for (const item of curatedList) {
        const exists = await PrayerPoint.findOne({
          title: item.title,
          category: cat,
        });
        if (!exists) {
          await PrayerPoint.create({
            ...item,
            startDate: new Date(),
            expiryDate: null,
          });
        } else {
          let changed = false;
          if ((!exists.titleTa || !exists.titleTa.trim()) && item.titleTa) {
            exists.titleTa = item.titleTa;
            changed = true;
          }
          if ((!exists.descriptionTa || !exists.descriptionTa.trim()) && item.descriptionTa) {
            exists.descriptionTa = item.descriptionTa;
            changed = true;
          }
          if (exists.status === "expired" || exists.status === "draft") {
            exists.status = "active";
            exists.startDate = new Date();
            exists.expiryDate = null;
            changed = true;
          }
          if (changed) await exists.save();
        }
      }
    }
  } catch (err) {
    console.error("Error ensuring automatic prayer topics:", err);
  }
}

/**
 * Refresh daily prayer points (runs every 24h)
 * - Expire past points
 * - Ensure categories have fallback content
 */
export async function refreshDailyPrayerPoints() {
  try {
    const now = new Date();

    // 1. Mark expired points
    const expiredRes = await PrayerPoint.updateMany(
      {
        expiryDate: { $ne: null, $lt: now },
        status: { $in: ["active", "approved"] },
      },
      {
        $set: { status: "expired" },
      }
    );
    if (expiredRes.modifiedCount > 0) {
      console.log(`[PrayerPoints] Expired ${expiredRes.modifiedCount} outdated prayer points.`);
    }

    // 2. Ensure fallback topics exist
    await ensureSeedAutomaticTopics();

    // 3. Update settings timestamp
    await PrayerPointSettings.findOneAndUpdate(
      { key: "default" },
      { lastRefreshedAt: now },
      { upsert: true }
    );

    console.log(`[PrayerPoints] Daily refresh completed at ${now.toISOString()}`);
    return { success: true, timestamp: now };
  } catch (err) {
    console.error("[PrayerPoints] Daily refresh error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch active prayer points in exact priority order:
 * 1. Tamil Nadu
 * 2. India
 * 3. Global
 *
 * Rules:
 * - Admin-managed active points have strict priority over automatic content in each category.
 * - If admin has points for Category X, Category X displays those admin points.
 * - If admin has no points for Category Y, Category Y displays automatic fallback points.
 * - Displays ALL available active points for that category.
 */
export async function getActivePrayerPoints() {
  const now = new Date();
  const settings = await getPrayerPointSettings();

  const categories = ["Church", "Tamil Nadu", "India", "Global"];
  const result = [];
  const categorySummary = {};

  for (const cat of categories) {
    // 1. Check for active admin prayer points
    const adminQuery = {
      category: cat,
      sourceType: "admin",
      status: "active",
      startDate: { $lte: now },
      $or: [{ expiryDate: null }, { expiryDate: { $gte: now } }],
    };

    let items = await PrayerPoint.find(adminQuery)
      .sort({ isPinned: -1, priority: -1, createdAt: -1 })
      .lean();

    const hasAdmin = items.length > 0;

    // 2. Fallback to automatic if no admin points (Only for Tamil Nadu, India, Global; Church is strictly admin-managed)
    if (!hasAdmin && cat !== "Church") {
      const catKey =
        cat === "Tamil Nadu" ? "tamilNadu" : cat === "India" ? "india" : "global";
      const isCatFallbackEnabled =
        settings.automaticFallbackEnabled !== false &&
        settings.categoryFallback?.[catKey] !== false;

      if (isCatFallbackEnabled) {
        const autoQuery = {
          category: cat,
          sourceType: "automatic",
          status: { $in: ["approved", "active"] },
          startDate: { $lte: now },
          $or: [{ expiryDate: null }, { expiryDate: { $gte: now } }],
        };

        items = await PrayerPoint.find(autoQuery)
          .sort({ isPinned: -1, priority: -1, createdAt: -1 })
          .lean();

        // If still empty (e.g. fresh DB before seeding), provide from curated in-memory pool
        if (items.length === 0 && CURATED_FALLBACK_TOPICS[cat]) {
          items = CURATED_FALLBACK_TOPICS[cat].map((t, idx) => ({
            _id: `fallback-${cat}-${idx}`,
            ...t,
            createdAt: now,
            updatedAt: now,
          }));
        }
      }
    }

    categorySummary[cat] = {
      hasAdmin,
      count: items.length,
      sourceType: hasAdmin ? "admin" : "automatic",
    };

    result.push(...items);
  }

  return {
    prayerPoints: result,
    categories: categorySummary,
    totalCount: result.length,
    timestamp: now,
  };
}

/**
 * Initialize 24-hour cron schedule (Asia/Kolkata timezone)
 */
export function initPrayerPointCron() {
  // Run every day at 00:00 (midnight) IST
  cron.schedule(
    "0 0 * * *",
    async () => {
      console.log("[PrayerPoints] Running 24-hour daily prayer points refresh (Asia/Kolkata)...");
      await refreshDailyPrayerPoints();
    },
    {
      timezone: "Asia/Kolkata",
    }
  );

  // Run initial seed check asynchronously after startup
  setTimeout(() => {
    ensureSeedAutomaticTopics().catch((err) =>
      console.error("[PrayerPoints] Initial seed check error:", err)
    );
  }, 3000);
}
