import React, { useState, useEffect, useRef, useCallback, memo } from "react";
import { Pause, Play, Sparkles, Cake, HeartHandshake, BookOpen, CalendarHeart } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

// Curated Bible Blessing Verses for Celebrations (Bilingual Tamil & English)
export const BIRTHDAY_VERSES = [
  {
    id: "b-1",
    en: {
      ref: "Numbers 6:24–26",
      text: "Wishes the Lord’s abundant blessing, divine protection, shining favour, and lasting peace.",
    },
    ta: {
      ref: "எண்ணாகமம் 6:24–26",
      text: "கர்த்தரின் பரிபூரண ஆசீர்வாதம், தெய்வீகப் பாதுகாப்பு, பிரகாசமான கிருபை மற்றும் சமாதானத்திற்கான வாழ்த்து.",
    },
  },
  {
    id: "b-2",
    en: {
      ref: "Jeremiah 29:11",
      text: "Encourages hope with God’s purposeful plans to prosper you and grant a future filled with joy.",
    },
    ta: {
      ref: "எரேமியா 29:11",
      text: "எதிர்கால நம்பிக்கையையும், சமாதானத்தையும், பரிபூரண நன்மையையும் அருளும் தேவனின் நல்நோக்கங்களை நினைவூட்டும் வாழ்த்து.",
    },
  },
  {
    id: "b-3",
    en: {
      ref: "Psalm 20:4",
      text: "Prays that God grants every righteous desire of your heart and crowns all your plans with success.",
    },
    ta: {
      ref: "சங்கீதம் 20:4",
      text: "உங்கள் இருதயத்தின் நல்வேண்டுதல்களைத் தந்து, உங்கள் முயற்சிகள் அனைத்தையும் தேவன் வெற்றியாக்க வாழ்த்தும் ஜெபம்.",
    },
  },
  {
    id: "b-4",
    en: {
      ref: "Psalm 118:24",
      text: "Celebrates this special day as the Lord’s wondrous creation, meant for abundant joy and gladness.",
    },
    ta: {
      ref: "சங்கீதம் 118:24",
      text: "கர்த்தர் உண்டுபண்ணின இந்த விசேஷித்த நாளில் மனமகிழ்ச்சியோடும் நன்றியோடும் களிகூர அழைக்கும் கொண்டாட்ட வாழ்த்து.",
    },
  },
  {
    id: "b-5",
    en: {
      ref: "3 John 1:2",
      text: "Blesses you with vibrant health, thriving spiritual well-being, and prosperity in all you do.",
    },
    ta: {
      ref: "3 யோவான் 1:2",
      text: "உங்கள் ஆத்துமா வாழ்வதுபோல எல்லாவற்றிலும் செழித்து, நல்ல ஆரோக்கியத்தோடு வாழ்த்தும் ஆசீர்வாதம்.",
    },
  },
  {
    id: "b-6",
    en: {
      ref: "Proverbs 9:11",
      text: "Highlights divine wisdom as the fountain that multiplies your days and adds joyful years to your life.",
    },
    ta: {
      ref: "நீதிமொழிகள் 9:11",
      text: "தேவ ஞானத்தினால் உங்கள் வாழ்நாட்கள் பெருகி, மகிழ்ச்சியான ஆயுசு கூடும் என்பதை உணர்த்தும் ஆசீர்வாதம்.",
    },
  },
  {
    id: "b-7",
    en: {
      ref: "James 1:17",
      text: "Celebrates your life as a precious, perfect gift of grace bestowed by the Father of heavenly lights.",
    },
    ta: {
      ref: "யாக்கோபு 1:17",
      text: "பரலோகத் தந்தையிடமிருந்து வரும் நன்மையான, பூரணமான ஆசீர்வாத ஈவாக உங்கள் வாழ்க்கையைப் போற்றும் வாழ்த்து.",
    },
  },
  {
    id: "b-8",
    en: {
      ref: "Psalm 90:14",
      text: "Prays that God’s steadfast love satisfies you each morning so all your days are filled with singing and praise.",
    },
    ta: {
      ref: "சங்கீதம் 90:14",
      text: "தேவனுடைய கிருபையினால் காலைதோறும் திருப்தியாகி, வாழ்நாளெல்லாம் மகிழ்ச்சியோடும் துதியோடும் வாழும் ஆசீர்வாதம்.",
    },
  },
  {
    id: "b-9",
    en: {
      ref: "Zephaniah 3:17",
      text: "Reassures that the Lord is with you in power, delighting over your life and rejoicing with joyful songs.",
    },
    ta: {
      ref: "செப்பனியா 3:17",
      text: "வல்லமையுள்ள தேவன் உங்களுடன் இருந்து, உங்கள்மேல் பிரியமாயிருந்து கம்பீரமாய்க் களிகூருகிறார் என்ற உற்சாக வாக்குத்தத்தம்.",
    },
  },
  {
    id: "b-10",
    en: {
      ref: "Ephesians 2:10",
      text: "Honours you as God’s wonderful masterpiece, created with purpose to shine and accomplish good works.",
    },
    ta: {
      ref: "எபேசியர் 2:10",
      text: "நற்கிரியைகளைச் செய்வதற்காக கிறிஸ்துவுக்குள் விசேஷித்த நோக்கத்தோடு சிருஷ்டிக்கப்பட்ட தேவனுடைய கைவேலைப்பாடு என்பதை நினைவூட்டும் வசனம்.",
    },
  },
  {
    id: "b-11",
    en: {
      ref: "Psalm 91:11",
      text: "Promises heavenly protection and divine guidance across every path throughout your coming year.",
    },
    ta: {
      ref: "சங்கீதம் 91:11",
      text: "வரும் ஆண்டின் ஒவ்வொரு நாளிலும், செல்லும் எல்லா வழிகளிலும் தேவதூதர்கள் காக்கும் தெய்வீகப் பாதுகாப்பு வாக்குத்தத்தம்.",
    },
  },
  {
    id: "b-12",
    en: {
      ref: "Proverbs 3:1–2",
      text: "Connects walking in God’s truth with abundant vitality, length of fruitful days, and deep peace.",
    },
    ta: {
      ref: "நீதிமொழிகள் 3:1–2",
      text: "தேவனுடைய போதனைகளைக் காத்து நடப்பதினால் நல்வாழ்வும், நீடித்த நாட்களும், நிலையான சமாதானமும் பெருகும் என்ற வாழ்த்து.",
    },
  },
  {
    id: "b-13",
    en: {
      ref: "Deuteronomy 28:6",
      text: "Pronounces divine favour and fruitful blessings over your coming in and going out in every endeavor.",
    },
    ta: {
      ref: "உபாகமம் 28:6",
      text: "நீங்கள் உள்ளே வரும்போதும் வெளியே போகும்போதும் எல்லா முயற்சிகளிலும் தேவ ஆசீர்வாதம் தங்கும் என்ற அன்றாட வாழ்த்து.",
    },
  },
  {
    id: "b-14",
    en: {
      ref: "Psalm 37:4",
      text: "Encourages finding delight in the Lord as He fulfills your deepest prayers and aspirations with joy.",
    },
    ta: {
      ref: "சங்கீதம் 37:4",
      text: "கர்த்தரிடத்தில் மனமகிழ்ச்சியாய் இருக்கும்போது, அவர் உங்கள் இருதயத்தின் நல்வேண்டுதல்களை நிறைவேற்றுவார் என்ற ஊக்க வாழ்த்து.",
    },
  },
  {
    id: "b-15",
    en: {
      ref: "Psalm 65:11",
      text: "Crowns your new year with God’s overflowing goodness, fruitful abundance, and rich blessings.",
    },
    ta: {
      ref: "சங்கீதம் 65:11",
      text: "புதிய ஆண்டை தேவனுடைய நன்மையினால் முடிசூட்டி, உங்கள் பாதைகளில் பரிபூரண ஆசீர்வாதங்களைப் பொழியும் வாக்குத்தத்தம்.",
    },
  },
  {
    id: "b-16",
    en: {
      ref: "Psalm 16:11",
      text: "Celebrates God illuminating the path of life, filling your heart with fullness of joy in His presence.",
    },
    ta: {
      ref: "சங்கீதம் 16:11",
      text: "ஜீவவழியை வெளிப்படுத்தி, தேவ சமூகத்தின் பரிபூரண ஆனந்தத்தினால் உங்கள் இதயத்தை நிரப்பும் ஆசீர்வாதம்.",
    },
  },
  {
    id: "b-17",
    en: {
      ref: "Proverbs 16:3",
      text: "Motivates committing every goal and dream to the Lord, trusting Him to establish your steps in victory.",
    },
    ta: {
      ref: "நீதிமொழிகள் 16:3",
      text: "புதிய ஆண்டின் திட்டங்களையும் செயல்களையும் கர்த்தருக்கு ஒப்புவித்து, வெற்றியைப் பெற்றுக்கொள்ள வழிநடத்தும் ஆசீர்வாதம்.",
    },
  },
  {
    id: "b-18",
    en: {
      ref: "Psalm 139:14",
      text: "Praises God for wonderfully crafting you with immense love, beauty, and unique divine purpose.",
    },
    ta: {
      ref: "சங்கீதம் 139:14",
      text: "பிரமிக்கத்தக்க அதிசயமாய் அன்போடு சிருஷ்டிக்கப்பட்டதற்காக தேவனைத் துதித்து, வாழ்வின் மேன்மையைப் போற்றும் நன்றி வாழ்த்து.",
    },
  },
  {
    id: "b-19",
    en: {
      ref: "Philippians 1:6",
      text: "Inspires joyful confidence that the Lord who began a good work in you will faithfully carry it to completion.",
    },
    ta: {
      ref: "பிலிப்பியர் 1:6",
      text: "உங்களில் நற்கிரியையைத் தொடங்கிய அன்பின் தேவன், அதை மகிமையோடு நிறைவேற்றி முடிப்பார் என்ற நம்பிக்கை வாழ்த்து.",
    },
  },
  {
    id: "b-20",
    en: {
      ref: "Lamentations 3:22–23",
      text: "Celebrates the Lord’s unfailing love and fresh mercies that greet you with hope and victory every morning.",
    },
    ta: {
      ref: "புலம்பல் 3:22–23",
      text: "காலைதோறும் புதிய கிருபைகளையும், மாறாத பேரன்பையும் அருளி வழிநடத்தும் உண்மையுள்ள தேவனைப் போற்றும் ஆசீர்வாதம்.",
    },
  },
];

export const ANNIVERSARY_VERSES = [
  {
    id: "w-1",
    en: {
      ref: "1 Corinthians 13:4–7",
      text: "Celebrates patient, kind, trusting, and enduring love that never gives up.",
    },
    ta: {
      ref: "1 கொரிந்தியர் 13:4–7",
      text: "நீடிய சாந்தமும் தயவுமுள்ள, சகலத்தையும் தாங்கி நிலைத்திருக்கும் உண்மையான அன்பின் இலக்கணம்.",
    },
  },
  {
    id: "w-2",
    en: {
      ref: "Ecclesiastes 4:9–12",
      text: "Highlights partnership, mutual support, and a cord of three strands not easily broken.",
    },
    ta: {
      ref: "பிரசங்கி 4:9–12",
      text: "இருவரும் இணைந்து செயல்படும் பலத்தையும், சீக்கிரமாய் அறாத முப்புரி நூலின் ஒற்றுமையையும் காட்டும் வசனம்.",
    },
  },
  {
    id: "w-3",
    en: {
      ref: "Song of Solomon 8:6–7",
      text: "Celebrates passionate, unquenchable love that endures every flood and season.",
    },
    ta: {
      ref: "உன்னதப்பாட்டு 8:6–7",
      text: "திரளான தண்ணீர்களாலும் அவிக்க முடியாத, ஆழமான மற்றும் மாறாத நேசத்தைக் கொண்டாடும் வசனம்.",
    },
  },
  {
    id: "w-4",
    en: {
      ref: "1 John 4:19",
      text: "Grounds the couple’s affection in the truth that their love flows from God first loving them.",
    },
    ta: {
      ref: "1 யோவான் 4:19",
      text: "தேவன் முந்தி நம்மிடத்தில் அன்புகூர்ந்தபடியால் நாமும் ஒருவரிலொருவர் அன்புகூருகிறோம் என்ற அடிப்படை சத்தியம்.",
    },
  },
  {
    id: "w-5",
    en: {
      ref: "Colossians 3:14",
      text: "Encourages putting on love above every virtue to bind the marriage in harmony.",
    },
    ta: {
      ref: "கொலோசெயர் 3:14",
      text: "எல்லாவற்றிற்கும் மேலாக பூரண சற்குணத்தின் கட்டாகிய அன்பைத் தரித்துக்கொள்ள அழைக்கும் வசனம்.",
    },
  },
  {
    id: "w-6",
    en: {
      ref: "1 Peter 4:8",
      text: "Emphasizes deep, steadfast love that graces a home with forgiveness and resilience.",
    },
    ta: {
      ref: "1 பேதுரு 4:8",
      text: "திரளான பாவங்களை மூடும் ஊக்கமான அன்பை எல்லாவற்றிற்கும் மேலாகக் கொண்டிருக்க ஊக்குவிக்கும் வசனம்.",
    },
  },
  {
    id: "w-7",
    en: {
      ref: "Proverbs 3:3–4",
      text: "Wishes the couple a life wrapped in loyalty and kindness, earning favor with God and people.",
    },
    ta: {
      ref: "நீதிமொழிகள் 3:3–4",
      text: "கிருபையும் சத்தியமும் விட்டுவிலகாமல் இருப்பதால் தேவன் மற்றும் மனிதர் கண்களில் தயை பெறும் ஆசீர்வாதம்.",
    },
  },
  {
    id: "w-8",
    en: {
      ref: "Ephesians 4:2–3",
      text: "Encourages humility, gentleness, and patience as daily keys to keeping peace at home.",
    },
    ta: {
      ref: "எபேசியர் 4:2–3",
      text: "மனத்தாழ்மை, சாந்தம் மற்றும் நீடிய பொறுமையோடு சமாதானக் கட்டினால் ஒருமைப்பாட்டைக் காக்கும் அறிவுரை.",
    },
  },
  {
    id: "w-9",
    en: {
      ref: "Ruth 1:16–17",
      text: "Expresses lifelong loyalty and devotion to walking together wherever life leads.",
    },
    ta: {
      ref: "ரூத் 1:16–17",
      text: "வாழ்க்கையின் எல்லாப் பாதைகளிலும் பிரியாமல் இணைந்து பயணிக்கும் வாழ்நாள் அர்ப்பணிப்பு வாக்குறுதி.",
    },
  },
  {
    id: "w-10",
    en: {
      ref: "Song of Solomon 3:4",
      text: "Joyfully celebrates finding and holding onto the one whom the soul loves.",
    },
    ta: {
      ref: "உன்னதப்பாட்டு 3:4",
      text: "என் ஆத்தும நேசரைக் கண்டுபிடித்துப் பற்றிக்கொண்டேன் என்ற மகிழ்ச்சியான காதல் கொண்டாட்டம்.",
    },
  },
  {
    id: "w-11",
    en: {
      ref: "Genesis 2:24",
      text: "Anchors marriage in God’s design of two lives uniting to become one flesh.",
    },
    ta: {
      ref: "ஆதியாகமம் 2:24",
      text: "இருவரும் ஒரே மாம்சமாயிருப்பார்கள் என்ற தேவனுடைய புனிதத் திருமண ஒழுங்கை உறுதிப்படுத்தும் வசனம்.",
    },
  },
  {
    id: "w-12",
    en: {
      ref: "Mark 10:9",
      text: "Affirms the sacred covenant that what God has joined together remains united.",
    },
    ta: {
      ref: "மாற்கு 10:9",
      text: "தேவன் இணைத்ததை மனுஷன் பிரிக்காதிருக்கக்கடவன் என்ற புனித உடன்படிக்கையின் உறுதிமொழி.",
    },
  },
  {
    id: "w-13",
    en: {
      ref: "1 John 4:12",
      text: "Celebrates how God lives in the couple and makes His love complete as they love each other.",
    },
    ta: {
      ref: "1 யோவான் 4:12",
      text: "ஒருவரிலொருவர் அன்புகூரும்போது தேவன் நமக்குள் நிலைத்திருந்து தம் அன்பைப் பூரணப்படுத்துகிறார் என்ற சத்தியம்.",
    },
  },
  {
    id: "w-14",
    en: {
      ref: "Proverbs 18:22",
      text: "Celebrates finding a spouse as finding a great treasure and receiving the Lord’s favor.",
    },
    ta: {
      ref: "நீதிமொழிகள் 18:22",
      text: "நல்ல வாழ்க்கைத் துணையைக் கண்டடைவது நன்மையையும் கர்த்தரின் தயவையும் பெறுவதற்குச் சமம் என்ற வாழ்த்து.",
    },
  },
  {
    id: "w-15",
    en: {
      ref: "Ephesians 5:25",
      text: "Calls for sacrificial, Christ-like love that cherishes and uplifts one’s spouse.",
    },
    ta: {
      ref: "எபேசியர் 5:25",
      text: "கிறிஸ்து சபையில் அன்புகூர்ந்ததுபோல தியாகமான, போற்றிப் பாதுகாக்கும் அன்பைக் காட்ட அழைக்கும் வசனம்.",
    },
  },
  {
    id: "w-16",
    en: {
      ref: "1 Corinthians 16:14",
      text: "Offers a concise, uplifting motto to let every action in the home be done in love.",
    },
    ta: {
      ref: "1 கொரிந்தியர் 16:14",
      text: "குடும்பத்தின் சகல காரியங்களும் அன்போடே செய்யப்படக்கடவது என்ற எளிய, வலிமையான தாரகமந்திரம்.",
    },
  },
  {
    id: "w-17",
    en: {
      ref: "Romans 12:10",
      text: "Encourages sincere devotion and honoring one another above oneself in daily marriage.",
    },
    ta: {
      ref: "ரோமர் 12:10",
      text: "ஒருவரிலொருவர் ஊக்கமான சிநேகமுள்ளவர்களாயிருந்து, கனம்பண்ணுகிறதில் ஒருவருக்கொருவர் முந்திக்கொள்ளும் பண்பு.",
    },
  },
  {
    id: "w-18",
    en: {
      ref: "Joshua 24:15",
      text: "Declares a shared family commitment to serving the Lord together as one household.",
    },
    ta: {
      ref: "யோசுவா 24:15",
      text: "நானும் என் வீட்டாருமோவென்றால் கர்த்தரையே சேவிப்போம் என்ற குடும்ப அர்ப்பணிப்பு பிரகடனம்.",
    },
  },
  {
    id: "w-19",
    en: {
      ref: "Psalm 127:1",
      text: "Reminds the couple that a lasting, joyful home is built when the Lord is its foundation.",
    },
    ta: {
      ref: "சங்கீதம் 127:1",
      text: "கர்த்தர் வீட்டைக் கட்டாராகில் அதைக் கட்டுகிறவர்களின் பிரயாசம் விருதா என்பதை நினைவூட்டும் அடித்தள வசனம்.",
    },
  },
  {
    id: "w-20",
    en: {
      ref: "Song of Solomon 2:16",
      text: "Celebrates mutual belonging, tenderness, and faithful devotion between husband and wife.",
    },
    ta: {
      ref: "உன்னதப்பாட்டு 2:16",
      text: "என் நேசர் என்னுடையவர், நான் அவருடையவள் என்ற பரஸ்பர அர்ப்பணிப்பும் நெருக்கமும் நிறைந்த வசனம்.",
    },
  },
];

/**
 * Fisher-Yates array shuffle that returns a new randomly shuffled array
 */
export function shuffleArray(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Creates a stable map of celebration ID/key -> assigned verse for the session.
 * Shuffles Birthday and Anniversary collections independently.
 * Assigns unique verses until each collection is exhausted, repeating only after exhaustion.
 * Birthday and Wedding Anniversary celebrations never share the same verse pool.
 */
export function createCelebrationVersesMap(celebrations = []) {
  const shuffledBirthdays = shuffleArray(BIRTHDAY_VERSES);
  const shuffledAnniversaries = shuffleArray(ANNIVERSARY_VERSES);

  let bCount = 0;
  let aCount = 0;

  const map = new Map();

  celebrations.forEach((c, idx) => {
    const isBirthday = c?.type === "birthday";
    const key = c?._id ? String(c._id) : `${c?.type || "unknown"}-${c?.name || idx}-${idx}`;

    if (isBirthday) {
      const verse = shuffledBirthdays[bCount % shuffledBirthdays.length];
      map.set(key, verse);
      bCount++;
    } else {
      const verse = shuffledAnniversaries[aCount % shuffledAnniversaries.length];
      map.set(key, verse);
      aCount++;
    }
  });

  return map;
}

/**
 * Retrieves the celebration's assigned verse from the session verses map,
 * or deterministically matches from the appropriate pool as a safe fallback.
 */
export const getCelebrationVerse = (celebration, index = 0, allCelebrations = [], versesMap = null) => {
  if (!celebration) return BIRTHDAY_VERSES[0];

  if (versesMap) {
    const key = celebration._id ? String(celebration._id) : `${celebration.type || "unknown"}-${celebration.name || index}-${index}`;
    if (versesMap.has(key)) {
      return versesMap.get(key);
    }
  }

  const isBirthday = celebration.type === "birthday";
  const pool = isBirthday ? BIRTHDAY_VERSES : ANNIVERSARY_VERSES;

  const typeIndex =
    allCelebrations.length > 0
      ? allCelebrations.filter((c, i) => i <= index && c?.type === celebration?.type).length - 1
      : index;

  const safeIndex = Math.max(0, typeIndex);
  return pool[safeIndex % pool.length];
};

/**
 * Formats the celebration display name.
 * For birthdays: returns member's name as-is.
 * For wedding anniversaries: automatically formats as "Mr. [Husband] & Mrs. [Wife]".
 */
export const getCelebrationDisplayName = (celebration) => {
  if (!celebration) return "";
  if (celebration.type === "birthday") {
    return celebration.name || "";
  }

  // Wedding Anniversary
  const h = (celebration.husbandName || "").trim().replace(/^mr\.?\s+/i, "");
  const w = (celebration.wifeName || "").trim().replace(/^(mrs|ms)\.?\s+/i, "");

  if (h && w) {
    return `Mr. ${h} & Mrs. ${w}`;
  }

  // Fallback for legacy records stored with celebration.name
  if (celebration.name) {
    const raw = celebration.name.trim();
    if (/^mr\./i.test(raw) || /^mr\s/i.test(raw)) {
      return raw;
    }
    const parts = raw.split(/\s*&\s*|\s+and\s+/i);
    if (parts.length === 2) {
      const p0 = parts[0].trim().replace(/^mr\.?\s+/i, "");
      const p1 = parts[1].trim().replace(/^(mrs|ms)\.?\s+/i, "");
      return `Mr. ${p0} & Mrs. ${p1}`;
    }
    return raw;
  }

  return "";
};

const CelebrationsCarousel = memo(function CelebrationsCarousel({ celebrations = [], loading = false }) {
  const { language, t } = useLanguage();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState("next");
  const [isHovered, setIsHovered] = useState(false);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [userInteractedAt, setUserInteractedAt] = useState(Date.now());
  const [reducedMotion, setReducedMotion] = useState(false);

  // Independent random shuffle for the current page session.
  // Stored in state so assignments remain completely stable across re-renders, carousel slides,
  // pause/play events, and language toggles. A fresh page visit triggers a fresh shuffle.
  const [versesMap, setVersesMap] = useState(() => createCelebrationVersesMap(celebrations));

  useEffect(() => {
    if (celebrations.length > 0) {
      setVersesMap((prevMap) => {
        const hasAll = celebrations.every((c, idx) => {
          const key = c?._id ? String(c._id) : `${c?.type || "unknown"}-${c?.name || idx}-${idx}`;
          return prevMap.has(key);
        });
        if (hasAll && prevMap.size >= celebrations.length) {
          return prevMap;
        }
        return createCelebrationVersesMap(celebrations);
      });
    }
  }, [celebrations]);

  // Touch swipe coordinates
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const touchEndX = useRef(0);
  const touchEndY = useRef(0);

  // Check prefers-reduced-motion
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mediaQuery.matches);
    const handler = (e) => setReducedMotion(e.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handler);
      return () => mediaQuery.removeEventListener("change", handler);
    }
  }, []);

  // Track document visibility to pause auto-scroll when tab is backgrounded
  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibilityChange = () => {
      setIsTabVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const total = celebrations.length;

  // Auto-clamp index if total changes
  useEffect(() => {
    if (total === 0) {
      setCurrentIndex(0);
    } else if (currentIndex >= total) {
      setCurrentIndex(0);
    }
  }, [total, currentIndex]);

  const handleNext = useCallback(() => {
    if (total <= 1) return;
    setDirection("next");
    setCurrentIndex((prev) => (prev + 1) % total);
    setUserInteractedAt(Date.now());
  }, [total]);

  const handlePrev = useCallback(() => {
    if (total <= 1) return;
    setDirection("prev");
    setCurrentIndex((prev) => (prev - 1 + total) % total);
    setUserInteractedAt(Date.now());
  }, [total]);

  const handleGoTo = useCallback(
    (idx) => {
      if (total <= 1 || idx === currentIndex) return;
      setDirection(idx > currentIndex ? "next" : "prev");
      setCurrentIndex(idx);
      setUserInteractedAt(Date.now());
    },
    [total, currentIndex]
  );

  // 5-second Auto-advance timer:
  // - Pauses when hovered
  // - Pauses when tab is hidden
  // - Pauses when user toggles pause
  // - Resets 5-second window whenever user manually interacts
  useEffect(() => {
    if (total <= 1) return;
    if (isHovered || isPausedByUser || !isTabVisible) return;

    const interval = setInterval(() => {
      setDirection("next");
      setCurrentIndex((prev) => (prev + 1) % total);
    }, 5000);

    return () => clearInterval(interval);
  }, [total, isHovered, isPausedByUser, isTabVisible, userInteractedAt]);

  // Touch Swipe Handlers (Mobile)
  const handleTouchStart = (e) => {
    if (!e.touches || !e.touches[0]) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (!e.touches || !e.touches[0]) return;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e) => {
    if (e && e.changedTouches && e.changedTouches[0]) {
      touchEndX.current = e.changedTouches[0].clientX;
      touchEndY.current = e.changedTouches[0].clientY;
    }
    const diffX = touchStartX.current - touchEndX.current;
    const diffY = touchStartY.current - touchEndY.current;
    // Horizontal swipe must be greater than vertical movement with at least 40px threshold
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 40) {
      if (diffX > 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  // Keyboard navigation when focused
  const handleKeyDown = (e) => {
    if (total <= 1) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handlePrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleNext();
    }
  };

  // 1. Loading State or Empty State - return null to prevent layout shifts or empty containers
  if (loading || total === 0) {
    return null;
  }

  const current = celebrations[currentIndex] || celebrations[0];
  const isBirthday = current.type === "birthday";
  const verseData = getCelebrationVerse(current, currentIndex, celebrations, versesMap);
  const verseObj = language === "ta" && verseData?.ta ? verseData.ta : verseData?.en || BIRTHDAY_VERSES[0].en;
  const displayName = getCelebrationDisplayName(current);

  return (
    <section
      className="relative mx-auto w-full focus:outline-none"
      tabIndex={0}
      data-is-hovered={isHovered ? "true" : "false"}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-roledescription="carousel"
      aria-label={t("Today's Celebrations")}
    >
      {/* Visually hidden status region for screen readers */}
      <div className="sr-only" role="status" aria-live="polite">
        {`Slide ${currentIndex + 1} of ${total}: ${displayName} - ${
          isBirthday ? "Birthday" : "Wedding Anniversary"
        }`}
      </div>

      <div className="relative flex items-center justify-center w-full">
        {/* Layer One: The Expansive Full-Width Spotlight Card Container */}
        <div
          className="w-full overflow-hidden rounded-[24px] shadow-xl bg-[#FDF9F4] border border-white/20 relative transition-all duration-300 hover:shadow-2xl"
          style={{ borderRadius: "24px" }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Animated Slide Content (Balanced Two-Column Desktop Layout) */}
          <div
            key={`${currentIndex}-${direction}`}
            className={`w-full px-5 py-4 sm:px-7 sm:py-5 md:px-8 md:py-5.5 flex flex-col justify-between ${
              reducedMotion
                ? "opacity-100"
                : direction === "next"
                ? "celebration-slide-next"
                : "celebration-slide-prev"
            }`}
            role="group"
            aria-roledescription="slide"
            aria-label={`${currentIndex + 1} of ${total}`}
          >
            {/* Main Content Area: Responsive 2-column on desktop (md:), stacked on mobile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-7 items-stretch">
              {/* Left Column: Celebration Announcement */}
              <div className="w-full flex flex-col justify-center text-center md:text-left space-y-1 sm:space-y-1.5">
                {/* 1. Category Badge & Celebration Icon */}
                <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
                  <div
                    className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#4D0519]/10 text-[#4D0519] shrink-0"
                    aria-label={isBirthday ? "Birthday" : "Anniversary"}
                  >
                    {isBirthday ? (
                      <Cake className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#4D0519]" strokeWidth={2.2} />
                    ) : (
                      <HeartHandshake className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#4D0519]" strokeWidth={2.2} />
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold uppercase tracking-widest bg-[#4D0519]/10 text-[#4D0519] border border-[#4D0519]/15 shadow-2xs">
                    <Sparkles className="h-3 w-3 text-amber-600 shrink-0" />
                    <span>{t(isBirthday ? "Birthday" : "Wedding Anniversary")}</span>
                  </span>
                </div>

                {/* 2. Short Greeting Heading */}
                <h4 className="text-lg sm:text-xl md:text-2xl font-extrabold text-[#4D0519] tracking-tight leading-tight">
                  {isBirthday ? `${t("Happy Birthday")}!` : `${t("Happy Wedding Anniversary")}!`}
                </h4>

                {/* 3. Person's or Couple's Names */}
                <div className="pt-0.5">
                  <span className="text-base sm:text-lg md:text-xl font-bold text-slate-900 tracking-tight leading-snug">
                    {displayName}
                  </span>
                </div>

                {/* 4. Short Blessing Message (1–2 lines max) */}
                <div className="pt-0.5">
                  {current.customMessage ? (
                    <p className="text-xs sm:text-sm text-slate-700 italic leading-snug font-serif line-clamp-2">
                      "{current.customMessage}"
                    </p>
                  ) : (
                    <p className="text-xs sm:text-sm text-slate-700 leading-snug font-medium line-clamp-2">
                      {isBirthday
                        ? language === "ta"
                          ? "தேவன் உங்களுக்கு மகிழ்ச்சியையும் சமாதானத்தையும் தந்து ஆசீர்வதிப்பாராக!"
                          : "May God bless you with joy, peace and happiness!"
                        : language === "ta"
                        ? "தேவன் உங்கள் குடும்ப வாழ்க்கையை அன்போடும் மகிழ்ச்சியோடும் ஆசீர்வதிப்பாராக!"
                        : "May God bless your journey together with love and joy!"}
                    </p>
                  )}
                </div>
              </div>

              {/* Right Column: Visually Distinct Bible Blessing Verse Area with Subtle Dotted Border */}
              <div className="w-full flex flex-col justify-center">
                <div className="bg-[#4D0519]/[0.03] border-2 border-dotted border-[#4D0519]/25 rounded-2xl p-4 sm:p-5 flex flex-col justify-between text-center md:text-left h-full shadow-2xs transition-all">
                  <div className="flex items-center justify-center md:justify-start gap-1.5 text-[10px] sm:text-[11px] font-extrabold text-[#4D0519]/80 uppercase tracking-widest mb-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#4D0519]/80 shrink-0" strokeWidth={2.2} />
                    <span>{t("Blessing Verse")}</span>
                  </div>
                  <blockquote className="text-xs sm:text-sm md:text-[14.5px] text-slate-800 italic leading-relaxed font-serif">
                    "{verseObj.text}"
                  </blockquote>
                  <div className="mt-2 text-[11px] sm:text-xs font-bold text-[#4D0519] text-right tracking-wide">
                    — {verseObj.ref}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Metadata: Church Name, Slide Counter & Location */}
            <div className="mt-3.5 pt-2.5 border-t border-[#4D0519]/15 flex items-center justify-between text-[11px] sm:text-xs font-semibold text-[#4D0519]/85">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4D0519]/60" />
                <span>{language === "ta" ? "மெத்தடிஸ்ட் தமிழ் திருச்சபை" : "Methodist Tamil Church"}</span>
              </span>

              {total > 1 && (
                <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#4D0519]/10 text-[#4D0519]">
                  {currentIndex + 1} / {total}
                </span>
              )}

              <span>{language === "ta" ? "பாடிகுப்பம்" : "Padikuppam"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Controls: Compact Pagination Indicators & Auto-scroll Pause/Play Button (No Arrow Buttons) */}
      {total > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5">
          {celebrations.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleGoTo(idx)}
              aria-label={`Go to celebration ${idx + 1}`}
              aria-current={idx === currentIndex ? "true" : "false"}
              className={`h-1.5 sm:h-2 transition-all duration-300 rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                idx === currentIndex
                  ? "w-6 sm:w-7 bg-amber-300 shadow-xs"
                  : "w-2 sm:w-2.5 bg-white/40 hover:bg-white/70"
              }`}
            />
          ))}

          {/* Accessible Auto-scroll Pause/Play Toggle Button (WCAG 2.2.2) */}
          <button
            type="button"
            onClick={() => setIsPausedByUser((p) => !p)}
            aria-label={isPausedByUser ? "Resume auto-scroll" : "Pause auto-scroll"}
            className="ml-1.5 p-1 rounded-full bg-white/10 hover:bg-white/20 text-[#FDF9F4] text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            title={isPausedByUser ? "Resume auto-scroll" : "Pause auto-scroll"}
          >
            {isPausedByUser ? <Play className="h-2.5 w-2.5" /> : <Pause className="h-2.5 w-2.5" />}
          </button>
        </div>
      )}
    </section>
  );
});

export default CelebrationsCarousel;
