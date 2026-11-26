import { useState, useEffect, useRef, useCallback } from "react";
import { useLanguage } from "../context/LanguageContext";
import bibleLogo from "../assets/bible-logo.png";
import methodistLogo from "../assets/methodist-logo.png";

/**
 * Parses an rgb() or rgba() string into { r, g, b, a }.
 */
function parseRgba(colorStr) {
  if (!colorStr || colorStr === "transparent" || colorStr === "inherit") return null;
  const match = colorStr.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (!match) return null;
  return {
    r: parseInt(match[1], 10),
    g: parseInt(match[2], 10),
    b: parseInt(match[3], 10),
    a: match[4] !== undefined ? parseFloat(match[4]) : 1,
  };
}

/**
 * Calculates WCAG relative luminance from 0 (black) to 1 (white).
 */
function getLuminance(r, g, b) {
  const sRGB = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * sRGB[0] + 0.7152 * sRGB[1] + 0.0722 * sRGB[2];
}

/**
 * Classifies a background color or background-image/gradient as dark (true) or light (false).
 * Returns null if the color is transparent / non-existent.
 */
function classifyColor(colorStr, bgImgStr) {
  // Check gradient or background image first
  if (bgImgStr && bgImgStr !== "none") {
    const lower = bgImgStr.toLowerCase();
    if (
      lower.includes("54091b") ||
      lower.includes("4d0519") ||
      lower.includes("531b24") ||
      lower.includes("5c1223") ||
      lower.includes("7f1730") ||
      lower.includes("2a050e") ||
      lower.includes("0f172a") ||
      lower.includes("1e293b") ||
      lower.includes("rgba(77, 5, 25") ||
      lower.includes("rgba(84, 9, 27") ||
      lower.includes("rgba(83, 27, 36")
    ) {
      return true; // dark
    }
    if (
      lower.includes("f4efe7") ||
      lower.includes("fdf9f4") ||
      lower.includes("ffffff") ||
      lower.includes("f8f4ec") ||
      lower.includes("e7dac3") ||
      lower.includes("ddd0b8") ||
      lower.includes("d8cbb7")
    ) {
      return false; // light
    }
  }

  const parsed = parseRgba(colorStr);
  if (!parsed || parsed.a < 0.25) return null; // transparent, keep traversing

  // Known burgundy / crimson / dark church colors
  if (
    (parsed.r <= 120 && parsed.g <= 45 && parsed.b <= 55) ||
    (parsed.r <= 45 && parsed.g <= 45 && parsed.b <= 45) ||
    (parsed.r <= 35 && parsed.g <= 45 && parsed.b <= 75)
  ) {
    return true; // dark
  }

  // Known cream / beige / white church colors
  if (
    (parsed.r >= 215 && parsed.g >= 200 && parsed.b >= 180) ||
    (parsed.r >= 240 && parsed.g >= 240 && parsed.b >= 235)
  ) {
    return false; // light
  }

  // Fallback: WCAG luminance threshold
  return getLuminance(parsed.r, parsed.g, parsed.b) < 0.35;
}

export default function ScrollToTop() {
  const { t } = useLanguage();
  const [isVisible, setIsVisible] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [bottomOffset, setBottomOffset] = useState(32);
  const [isMobile, setIsMobile] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);

  const checkThemeAndVisibility = useCallback(() => {
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const shouldBeVisible = scrollY > 300;
    setIsVisible(shouldBeVisible);

    const isSmall = typeof window !== "undefined" && window.innerWidth < 640;
    setIsMobile(isSmall);

    const baseBottom = isSmall ? 24 : 32;
    const buttonHeight = isSmall ? 48 : 56;
    const gapAboveFooter = isSmall ? 20 : 24;

    // Boundary detection: stop before footer and at end of Contact section
    const footerEl = typeof document !== "undefined" ? document.querySelector("footer") : null;
    const contactEl = typeof document !== "undefined" ? document.getElementById("contact") : null;

    let boundaryTop = window.innerHeight;
    let foundBoundary = false;

    if (footerEl) {
      const footerRect = footerEl.getBoundingClientRect();
      boundaryTop = footerRect.top;
      foundBoundary = true;
    }

    if (contactEl) {
      const contactRect = contactEl.getBoundingClientRect();
      if (contactRect.bottom < boundaryTop) {
        boundaryTop = contactRect.bottom;
        foundBoundary = true;
      }
    }

    let calculatedBottom = baseBottom;
    if (foundBoundary) {
      // Button bottom must stay above boundaryTop with clean gap
      const pushUpBottom = window.innerHeight - boundaryTop + gapAboveFooter;
      if (pushUpBottom > baseBottom) {
        calculatedBottom = pushUpBottom;
      }
    }

    setBottomOffset(calculatedBottom);

    // Compute effective center of button in viewport coordinates using the target calculatedBottom
    // to avoid stale layout rects during footer push-up transitions.
    const baseRight = isSmall ? 24 : 32;
    const rawX = window.innerWidth - baseRight - buttonHeight / 2;
    const rawY = window.innerHeight - calculatedBottom - buttonHeight / 2;
    const x = Math.round(Math.min(Math.max(rawX, 1), window.innerWidth - 1));
    const y = Math.round(Math.min(Math.max(rawY, 1), window.innerHeight - 1));

    // Get elements underneath the button center
    const elements = typeof document !== "undefined" ? document.elementsFromPoint(x, y) : [];
    if (!elements || elements.length === 0) return;

    // Filter out the container, button, its descendants, modal overlays and tooltips
    const filtered = elements.filter(
      (el) =>
        el &&
        el !== containerRef.current &&
        !containerRef.current?.contains(el) &&
        el !== buttonRef.current &&
        !buttonRef.current?.contains(el) &&
        !el.closest?.("[data-scroll-to-top-container]") &&
        !el.closest?.("button[aria-label='Scroll to Top']") &&
        !el.closest?.("[role='dialog']") &&
        !el.closest?.("[aria-modal='true']") &&
        !el.closest?.("[role='tooltip']") &&
        !el.classList?.contains("modal-backdrop")
    );

    let detectedDark = null;

    // 1. First, identify the underlying macro section or footer behind the button
    let sectionContainer = null;
    for (const el of filtered) {
      const sec = el.closest?.("section, footer, header, main, [id^='cms-sec-'], div[class*='cms-sec-']");
      if (sec) {
        // If it's an inner carousel section without an ID, look for the parent section
        if (sec.tagName === "SECTION" && !sec.id && sec.parentElement?.closest("section, footer")) {
          sectionContainer = sec.parentElement.closest("section, footer");
        } else {
          sectionContainer = sec;
        }
        break;
      }
    }

    if (sectionContainer) {
      let curr = sectionContainer;
      while (curr && curr !== document.documentElement) {
        const style = window.getComputedStyle(curr);
        const result = classifyColor(style.backgroundColor, style.backgroundImage);
        if (result !== null) {
          detectedDark = result;
          break;
        }

        // Semantic section fallback check
        const secId = (curr.id || "").toLowerCase();
        const secClass = (curr.className || "").toString().toLowerCase();

        if (
          secId === "events" ||
          secId === "pastor" ||
          secId === "youtube" ||
          secId === "hero" ||
          curr.tagName === "FOOTER" ||
          secClass.includes("54091b") ||
          secClass.includes("4d0519") ||
          secClass.includes("531b24")
        ) {
          detectedDark = true;
          break;
        } else if (
          secId === "history" ||
          secId === "gallery" ||
          secId === "pastor-message" ||
          secId === "books" ||
          secClass.includes("f4efe7") ||
          secClass.includes("fdf9f4")
        ) {
          detectedDark = false;
          break;
        }

        curr = curr.parentElement;
      }
    }

    // 2. If no section was found or it was completely transparent, traverse up from filtered elements
    // skipping transient interactive / form controls
    if (detectedDark === null) {
      for (const el of filtered) {
        const tag = el.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          tag === "BUTTON" ||
          tag === "A" ||
          tag === "SPAN" ||
          tag === "LABEL" ||
          tag === "IMG" ||
          tag === "SVG" ||
          tag === "PATH"
        ) {
          continue;
        }

        let curr = el;
        while (curr && curr !== document.documentElement) {
          const style = window.getComputedStyle(curr);
          const result = classifyColor(style.backgroundColor, style.backgroundImage);
          if (result !== null) {
            detectedDark = result;
            break;
          }
          curr = curr.parentElement;
        }
        if (detectedDark !== null) break;
      }
    }

    // 3. Fallback: check document.body background
    if (detectedDark === null && document.body) {
      const bodyStyle = window.getComputedStyle(document.body);
      const result = classifyColor(bodyStyle.backgroundColor, bodyStyle.backgroundImage);
      detectedDark = result !== null ? result : false;
    }

    setIsDark(Boolean(detectedDark));
  }, []);

  useEffect(() => {
    let ticking = false;

    const handleScrollOrResize = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          checkThemeAndVisibility();
          ticking = false;
        });
        ticking = true;
      }
    };

    // Initial check
    checkThemeAndVisibility();

    window.addEventListener("scroll", handleScrollOrResize, { passive: true });
    window.addEventListener("resize", handleScrollOrResize, { passive: true });
    window.addEventListener("homepageDataReady", handleScrollOrResize);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        handleScrollOrResize();
      });
      if (document.body) {
        resizeObserver.observe(document.body);
      }
      const footer = document.querySelector("footer");
      if (footer) {
        resizeObserver.observe(footer);
      }
    }

    return () => {
      window.removeEventListener("scroll", handleScrollOrResize);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("homepageDataReady", handleScrollOrResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [checkThemeAndVisibility]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const label = t("Scroll to Top");

  return (
    <div
      ref={containerRef}
      data-scroll-to-top-container="true"
      style={{
        bottom: `calc(${bottomOffset}px + env(safe-area-inset-bottom, 0px))`,
        right: `calc(${isMobile ? 24 : 32}px + env(safe-area-inset-right, 0px))`,
      }}
      className={`fixed z-40 transition-opacity duration-300 ease-out ${
        isVisible
          ? "opacity-100 pointer-events-auto"
          : "opacity-0 pointer-events-none"
      }`}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={scrollToTop}
        aria-label={label}
        data-logo={isDark ? "bible" : "methodist"}
        data-theme={isDark ? "dark-bg" : "light-bg"}
        tabIndex={isVisible ? 0 : -1}
        className={`group relative flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full backdrop-blur-md transition-all duration-300 ease-out transform hover:scale-110 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EFBF04] focus-visible:ring-offset-2 ${
          isVisible ? "scale-100 translate-y-0" : "scale-75 translate-y-3"
        } ${
          isDark
            ? "bg-[#FDF9F4]/95 text-[#4D0519] border border-[#4D0519]/20 shadow-[0_6px_20px_rgba(0,0,0,0.4)] hover:border-[#4D0519]/40 hover:shadow-[0_8px_25px_rgba(0,0,0,0.55)]"
            : "bg-[#4D0519]/90 text-[#EFBF04] border border-[#EFBF04]/30 shadow-[0_6px_20px_rgba(77,5,25,0.25)] hover:border-[#EFBF04]/60 hover:shadow-[0_8px_25px_rgba(77,5,25,0.35)]"
        }`}
      >
        {/* Dark background behind button: bible-logo.png (dark cross on light circular button) */}
        <img
          src={bibleLogo}
          alt=""
          aria-hidden="true"
          className={`absolute w-7 h-7 sm:w-8 sm:h-8 object-contain transition-all duration-300 ease-in-out pointer-events-none ${
            isDark ? "opacity-100 scale-100" : "opacity-0 scale-75"
          }`}
        />

        {/* Light background behind button: methodist-logo.png (light cross on dark circular button) */}
        <img
          src={methodistLogo}
          alt=""
          aria-hidden="true"
          className={`absolute w-7 h-7 sm:w-8 sm:h-8 object-contain transition-all duration-300 ease-in-out pointer-events-none ${
            !isDark ? "opacity-100 scale-100" : "opacity-0 scale-75"
          }`}
        />

        {/* Desktop Hover Tooltip */}
        <span
          role="tooltip"
          className={`hidden sm:block absolute right-full mr-3 top-1/2 -translate-y-1/2 pointer-events-none whitespace-nowrap px-3 py-1.5 text-xs font-semibold rounded-lg shadow-lg transition-all duration-200 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 ${
            isDark
              ? "bg-[#FDF9F4]/95 text-[#4D0519] border border-[#4D0519]/20 shadow-[#4D0519]/15"
              : "bg-[#2A050E]/95 text-[#FDF9F4] border border-[#EFBF04]/30 shadow-black/50"
          }`}
        >
          {label}
        </span>
      </button>
    </div>
  );
}
