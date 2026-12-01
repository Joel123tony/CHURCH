/**
 * Phonetic Tamil-to-Thanglish transliterator for church song lyrics.
 * Preserves all line breaks, blank lines, punctuation, numbers, and existing Latin text.
 */

const VOWELS = {
  "அ": "a",
  "ஆ": "aa",
  "இ": "i",
  "ஈ": "ee",
  "உ": "u",
  "ஊ": "oo",
  "எ": "e",
  "ஏ": "ae",
  "ஐ": "ai",
  "ஒ": "o",
  "ஓ": "o",
  "ஔ": "au",
};

const VOWEL_SIGNS = {
  "\u0BBE": "aa", // ா
  "\u0BBF": "i",  // ி
  "\u0BC0": "ee", // ீ
  "\u0BC1": "u",  // ு
  "\u0BC2": "oo", // ூ
  "\u0BC6": "e",  // ெ
  "\u0BC7": "ae", // ே
  "\u0BC8": "ai", // ை
  "\u0BCA": "o",  // ொ
  "\u0BCB": "o",  // ோ
  "\u0BCC": "au", // ௌ
};

const PULLI = "\u0BCD"; // ்

const BASE_CONSONANTS = {
  "க": "k",
  "ங": "ng",
  "ச": "s",
  "ஞ": "gn",
  "ட": "t",
  "ண": "n",
  "த": "th",
  "ந": "n",
  "ன": "n",
  "ப": "p",
  "ம": "m",
  "ய": "y",
  "ர": "r",
  "ற": "r",
  "ல": "l",
  "ள": "l",
  "ழ": "zh",
  "வ": "v",
  "ஜ": "j",
  "ஷ": "sh",
  "ஸ": "s",
  "ஹ": "h",
};

const isTamilChar = (ch) => /[\u0B80-\u0BFF]/.test(ch);
const isTamilVowelSign = (ch) => Object.prototype.hasOwnProperty.call(VOWEL_SIGNS, ch);

/**
 * Transliterate a single contiguous Tamil word into natural readable Thanglish
 */
function transliterateTamilWord(word) {
  const chars = Array.from(word);
  let out = "";
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    // ஃ (Aytham)
    if (ch === "ஃ") {
      out += "k";
      i++;
      continue;
    }

    // Independent vowel
    if (VOWELS[ch]) {
      out += VOWELS[ch];
      i++;
      continue;
    }

    // Consonant
    if (BASE_CONSONANTS[ch]) {
      const next = chars[i + 1];
      const next2 = chars[i + 2];
      const next3 = chars[i + 3];

      // Special cluster: க்ஷ (ksh)
      if (ch === "க" && next === PULLI && next2 === "ஷ") {
        if (next3 === PULLI) {
          out += "ksh";
          i += 4;
        } else if (isTamilVowelSign(next3)) {
          out += "ksh" + VOWEL_SIGNS[next3];
          i += 4;
        } else {
          out += "ksha";
          i += 3;
        }
        continue;
      }

      // Special cluster: ன்ற (ndr)
      if (ch === "ன" && next === PULLI && next2 === "ற") {
        if (next3 === PULLI) {
          out += "ndr";
          i += 4;
        } else if (isTamilVowelSign(next3)) {
          out += "ndr" + VOWEL_SIGNS[next3];
          i += 4;
        } else {
          out += "ndra";
          i += 3;
        }
        continue;
      }

      // Special cluster: ற்ற (ttr / tr)
      if (ch === "ற" && next === PULLI && next2 === "ற") {
        if (next3 === PULLI) {
          out += "tr";
          i += 4;
        } else if (isTamilVowelSign(next3)) {
          out += "tr" + VOWEL_SIGNS[next3];
          i += 4;
        } else {
          out += "tra";
          i += 3;
        }
        continue;
      }

      // Special cluster: ங்க (ng / ngk -> ng + voiced g)
      if (ch === "ங" && next === PULLI && next2 === "க") {
        if (next3 === PULLI) {
          out += "ng";
          i += 4;
        } else if (isTamilVowelSign(next3)) {
          out += "ng" + VOWEL_SIGNS[next3];
          i += 4;
        } else {
          out += "nga";
          i += 3;
        }
        continue;
      }

      // Special cluster: ஞ்ச (nj)
      if (ch === "ஞ" && next === PULLI && next2 === "ச") {
        if (next3 === PULLI) {
          out += "nj";
          i += 4;
        } else if (isTamilVowelSign(next3)) {
          out += "nj" + VOWEL_SIGNS[next3];
          i += 4;
        } else {
          out += "nja";
          i += 3;
        }
        continue;
      }

      // Geminated stop clusters: க்க, ச்ச, ட்ட, தத (த்த), ப்ப
      if (next === PULLI && next2 === ch) {
        let gem = BASE_CONSONANTS[ch] + BASE_CONSONANTS[ch];
        if (ch === "ச") gem = "ch";
        else if (ch === "த") gem = "thth";

        if (next3 === PULLI) {
          out += gem;
          i += 4;
        } else if (isTamilVowelSign(next3)) {
          out += gem + VOWEL_SIGNS[next3];
          i += 4;
        } else {
          out += gem + "a";
          i += 3;
        }
        continue;
      }

      // Pure consonant (followed by pulli)
      if (next === PULLI) {
        let pure = BASE_CONSONANTS[ch];
        if (ch === "ங") pure = "ng";
        else if (ch === "ஞ") pure = "nj";
        else if (ch === "ச") pure = "ch";
        out += pure;
        i += 2;
        continue;
      }

      // Single consonant (determine context-sensitive voicing when non-initial)
      let cSound = BASE_CONSONANTS[ch];
      const isInitial = i === 0;
      const prevOut = out.slice(-1);
      const prev2Out = out.slice(-2);

      if (!isInitial) {
        const afterNasalOrVowel =
          /[aeiou]$/.test(prevOut) || /[mn]$/.test(prevOut) || prev2Out === "ng" || prev2Out === "nj";

        if (ch === "க" && afterNasalOrVowel) {
          cSound = "g";
        } else if (ch === "ப" && (prevOut === "n" || prevOut === "m" || /[aeiou]$/.test(prevOut))) {
          cSound = "b";
        } else if (ch === "ட" && afterNasalOrVowel) {
          cSound = "d";
        } else if (ch === "ச" && (prevOut === "n" || prev2Out === "nj")) {
          cSound = "j";
        }
      }

      if (isTamilVowelSign(next)) {
        out += cSound + VOWEL_SIGNS[next];
        i += 2;
      } else {
        out += cSound + "a";
        i += 1;
      }
      continue;
    }

    // Fallback for any other Tamil symbol
    out += ch;
    i++;
  }

  // Clean final "o" / "e" readability tweaks if needed (keep simple & consistent)
  return out;
}

/**
 * Convert Tamil text (potentially multiline with mixed English/punctuation) to readable Thanglish.
 */
export function tamilToThanglish(text) {
  if (!text || typeof text !== "string") return "";

  return text
    .split(/(\r?\n)/)
    .map((line) => {
      if (line === "\n" || line === "\r\n") return line;
      // Split into contiguous Tamil sequences vs non-Tamil sequences
      return line.replace(/[\u0B80-\u0BFF]+/g, (segment) => transliterateTamilWord(segment));
    })
    .join("");
}

export default tamilToThanglish;
