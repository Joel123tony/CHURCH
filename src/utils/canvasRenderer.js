import darkLogoUrl from '../assets/methodist-logo.png';
import lightLogoUrl from '../assets/bible-logo.png';

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.crossOrigin = 'Anonymous';
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

let cachedDarkLogo = null;
let cachedLightLogo = null;

export const getRecommendedFontSize = (verseCount = 1) => {
  if (verseCount <= 1) return 36;
  if (verseCount === 2) return 30;
  if (verseCount === 3) return 26;
  if (verseCount === 4) return 22;
  return 20;
};

const hexToRgb = (hex) => {
  let c = hex.substring(1);
  if (c.length === 3) {
    c = c.split('').map((x) => x + x).join('');
  }
  return {
    r: parseInt(c.substring(0, 2), 16),
    g: parseInt(c.substring(2, 4), 16),
    b: parseInt(c.substring(4, 6), 16),
  };
};

const getBackgroundBrightness = (theme) => {
  let color = '#FFFFFF';

  if (theme.bg.type === 'solid') {
    color = theme.bg.color;
  } else if (theme.bg.type === 'linear' || theme.bg.type === 'radial') {
    if (theme.bg.stops && theme.bg.stops.length > 0) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      theme.bg.stops.forEach((stop) => {
        const rgb = hexToRgb(stop.color);
        rSum += rgb.r;
        gSum += rgb.g;
        bSum += rgb.b;
      });
      const avgR = rSum / theme.bg.stops.length;
      const avgG = gSum / theme.bg.stops.length;
      const avgB = bSum / theme.bg.stops.length;
      return 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
    }
  }

  const rgb = hexToRgb(color);
  return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
};

const splitGraphemes = (text, language) => {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(language === 'ta' ? 'ta' : 'en', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
};

function wrapSingleParagraph(context, para, maxWidth, language) {
  const cleaned = para.trim();
  if (!cleaned) return [];

  const words = cleaned.split(/\s+/);
  const lines = [];
  let currentLine = '';

  const pushTokenSafely = (token) => {
    if (context.measureText(token).width <= maxWidth) {
      currentLine = token;
      return;
    }
    const graphemes = splitGraphemes(token, language);
    let chunk = '';
    for (const g of graphemes) {
      if (context.measureText(chunk + g).width <= maxWidth) {
        chunk += g;
      } else {
        if (chunk) lines.push(chunk);
        chunk = g;
      }
    }
    currentLine = chunk;
  };

  for (const word of words) {
    if (!currentLine) {
      pushTokenSafely(word);
    } else {
      const candidate = `${currentLine} ${word}`;
      if (context.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        pushTokenSafely(word);
      }
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

function wrapVerseBlocks(context, text, verses, maxWidth, language, isMultiple) {
  if (Array.isArray(verses) && verses.length > 0) {
    if (!isMultiple && verses.length === 1) {
      const quoted = `"${verses[0].text}"`;
      return [quoted.split('\n').flatMap((p) => wrapSingleParagraph(context, p, maxWidth, language))];
    }
    return verses.map((entry) => {
      const verseLine = `${entry.verseNum}. ${entry.text}`;
      return verseLine.split('\n').flatMap((p) => wrapSingleParagraph(context, p, maxWidth, language));
    });
  }

  const rawText = isMultiple ? text : `"${text}"`;
  const rawBlocks = rawText.replace(/\r\n/g, '\n').split(/\n{2,}/);
  return rawBlocks
    .map((block) => block.split('\n').flatMap((p) => wrapSingleParagraph(context, p, maxWidth, language)))
    .filter((lines) => lines.length > 0);
}

async function ensureFontsReady(fontFamily) {
  try {
    if (typeof document === 'undefined' || !document.fonts) return;

    const timeout = new Promise((resolve) => setTimeout(resolve, 2500));
    const safeFamily = fontFamily || 'serif';
    const loaders = Promise.allSettled([
      document.fonts.ready,
      document.fonts.load(`400 48px ${safeFamily}`),
      document.fonts.load(`500 48px ${safeFamily}`),
      document.fonts.load(`700 48px ${safeFamily}`),
      document.fonts.load('700 28px sans-serif'),
    ]);

    await Promise.race([loaders, timeout]);
    await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 500))]);
  } catch {
    // Graceful fallback if FontFaceSet rejects offline
  }
}

function paintBackground(ctx, theme, width, height) {
  if (theme.bg.type === 'solid') {
    ctx.fillStyle = theme.bg.color;
    ctx.fillRect(0, 0, width, height);
  } else if (theme.bg.type === 'linear') {
    const scaleY = height / 1080;
    const grad = ctx.createLinearGradient(
      theme.bg.x0,
      theme.bg.y0 * scaleY,
      theme.bg.x1,
      theme.bg.y1 * scaleY
    );
    theme.bg.stops.forEach((stop) => grad.addColorStop(stop.offset, stop.color));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  if (theme.overlay && theme.overlay.type === 'radial') {
    const scaleY = height / 1080;
    const radiusScale = Math.max(1, scaleY);
    const grad = ctx.createRadialGradient(
      theme.overlay.x0,
      theme.overlay.y0 * scaleY,
      theme.overlay.r0,
      theme.overlay.x1,
      theme.overlay.y1 * scaleY,
      theme.overlay.r1 * radiusScale
    );
    theme.overlay.stops.forEach((stop) => grad.addColorStop(stop.offset, stop.color));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

export const renderVerseCanvas = async (options) => {
  const {
    width = 1080,
    height = 1080,
    theme,
    fontFamily,
    fontSize,
    minFontSize = 16,
    fontColor,
    textAlign = 'center',
    bookLocalized = '',
    chapter = '',
    verseNum = '',
    text = '',
    verses = null,
    language = 'ta',
    isMultiple = false,
  } = options;

  const fallbackStack = language === 'ta' ? "'Noto Serif Tamil', serif" : "'Playfair Display', serif";
  const effectiveFontFamily = fontFamily || fallbackStack;

  await ensureFontsReady(effectiveFontFamily);

  // Prepare logo image first so header height is exact
  const luminance = getBackgroundBrightness(theme);
  const isLightBackground = luminance > 128;
  const targetLogoUrl = isLightBackground ? lightLogoUrl : darkLogoUrl;
  let activeLogo = isLightBackground ? cachedLightLogo : cachedDarkLogo;

  if (!activeLogo) {
    try {
      activeLogo = await loadImage(targetLogoUrl);
      if (isLightBackground) {
        cachedLightLogo = activeLogo;
      } else {
        cachedDarkLogo = activeLogo;
      }
    } catch (e) {
      console.error('Failed to load logo', e);
    }
  }

  let textSpaceY = 100;
  if (activeLogo) {
    textSpaceY += 100 + 40; // logoHeight (100) + gap (40)
  }

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = height;
  const measureCtx = measureCanvas.getContext('2d');

  const safeGap = 40;
  const footerReserved = 160;
  const baseAvailableHeight = height - footerReserved - safeGap - textSpaceY;
  const textMaxWidth = width - 160;

  const referenceText = `${bookLocalized} ${chapter}:${verseNum}`.trim();
  const referenceFontSize = isMultiple ? 44 : 48;
  const referenceLineHeight = referenceFontSize * 1.25;
  measureCtx.font = `bold ${referenceFontSize}px ${effectiveFontFamily}, sans-serif`;
  const referenceLines = wrapSingleParagraph(measureCtx, referenceText, textMaxWidth, language);
  const referenceHeight = Math.max(1, referenceLines.length) * referenceLineHeight;
  const referenceGap = isMultiple ? 32 : 40;

  const scale = 2.4;
  const effectiveMinSize = Math.max(14, Math.min(fontSize, minFontSize));

  const computeLayoutAtSize = (candidateSize) => {
    const scaled = candidateSize * scale;
    const lh = language === 'ta' ? scaled * 1.65 : scaled * 1.48;
    const blockGap = isMultiple ? Math.max(14, Math.round(scaled * 0.55)) : 0;

    measureCtx.font = `500 ${scaled}px ${effectiveFontFamily}, serif`;
    const blocks = wrapVerseBlocks(measureCtx, text, verses, textMaxWidth, language, isMultiple);

    const totalLines = blocks.reduce((acc, b) => acc + b.length, 0);
    const totalGaps = Math.max(0, blocks.length - 1) * blockGap;
    const versesHeight = totalLines * lh + totalGaps;
    const totalContentHeight = referenceHeight + referenceGap + versesHeight;

    return {
      candidateSize,
      scaledFontSize: scaled,
      lineHeight: lh,
      blockGap,
      blocks,
      versesHeight,
      totalContentHeight,
    };
  };

  let chosenLayout = computeLayoutAtSize(fontSize);
  for (let size = fontSize; size >= effectiveMinSize; size -= 1) {
    const layout = size === fontSize ? chosenLayout : computeLayoutAtSize(size);
    chosenLayout = layout;
    if (layout.totalContentHeight <= baseAvailableHeight) {
      break;
    }
  }

  // Expand canvas height automatically when all verses at readable min font exceed 1080 height
  const finalHeight = Math.max(
    height,
    Math.ceil(textSpaceY + chosenLayout.totalContentHeight + safeGap + footerReserved)
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = finalHeight;
  const ctx = canvas.getContext('2d');

  paintBackground(ctx, theme, width, finalHeight);

  // Draw Logo (Top)
  if (activeLogo) {
    const logoHeight = 100;
    const logoWidth = activeLogo.width * (logoHeight / activeLogo.height);
    const logoX = (width - logoWidth) / 2;
    ctx.drawImage(activeLogo, logoX, 100, logoWidth, logoHeight);
  }

  // Draw Footer (Bottom)
  const dividerY = finalHeight - footerReserved;
  ctx.fillStyle = theme.accentColor;
  ctx.fillRect((width - 150) / 2, dividerY, 150, 4);

  ctx.fillStyle = fontColor;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = 0.9;
  if (ctx.letterSpacing !== undefined) {
    ctx.letterSpacing = '6px';
  }
  ctx.fillText('METHODIST TAMIL CHURCH', width / 2, finalHeight - 120);
  ctx.fillText('PADIKUPPAM', width / 2, finalHeight - 70);
  ctx.globalAlpha = 1.0;
  if (ctx.letterSpacing !== undefined) {
    ctx.letterSpacing = '0px';
  }

  // Vertical centering within available area
  const finalAvailableHeight = dividerY - safeGap - textSpaceY;
  const startY = textSpaceY + Math.max(0, (finalAvailableHeight - chosenLayout.totalContentHeight) / 2);

  // Draw Reference Above Verses
  ctx.fillStyle = fontColor;
  ctx.font = `bold ${referenceFontSize}px ${effectiveFontFamily}, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  referenceLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * referenceLineHeight);
  });

  // Draw Verse Blocks Below Reference
  let cursorY = startY + referenceHeight + referenceGap;
  ctx.font = `500 ${chosenLayout.scaledFontSize}px ${effectiveFontFamily}, serif`;
  ctx.textAlign = textAlign;
  ctx.textBaseline = 'top';

  let textX = width / 2;
  if (textAlign === 'left') textX = 80;
  if (textAlign === 'right') textX = width - 80;

  chosenLayout.blocks.forEach((blockLines, blockIdx) => {
    blockLines.forEach((line) => {
      ctx.fillText(line, textX, cursorY);
      cursorY += chosenLayout.lineHeight;
    });
    if (blockIdx < chosenLayout.blocks.length - 1) {
      cursorY += chosenLayout.blockGap;
    }
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve({
        blob,
        dataUrl: canvas.toDataURL('image/png'),
        finalFontSize: chosenLayout.candidateSize,
        width,
        height: finalHeight,
        blocksCount: chosenLayout.blocks.length,
      });
    }, 'image/png');
  });
};
