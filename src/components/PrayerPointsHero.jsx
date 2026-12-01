import { useState, useEffect, useMemo, memo } from "react";
import API from "../api/axios";
import { useLanguage } from "../context/LanguageContext";
import {
  HeartHandshake,
  ExternalLink,
  Share2,
  Check,
  CheckCircle2,
  Sparkles,
  MapPin,
  Globe2,
  Flag,
  Church,
} from "lucide-react";

// Priority order when viewing "All": Church -> Tamil Nadu -> India -> Global
const CATEGORY_PRIORITY = ["Church", "Tamil Nadu", "India", "Global", "World"];
const FILTER_CATEGORIES = ["All", "Tamil Nadu", "India", "World", "Church"];

const getCategoryIcon = (category) => {
  switch (category) {
    case "Church":
      return <Church className="h-2.5 w-2.5 shrink-0" />;
    case "Tamil Nadu":
      return <MapPin className="h-2.5 w-2.5 shrink-0" />;
    case "India":
      return <Flag className="h-2.5 w-2.5 shrink-0" />;
    case "Global":
    case "World":
      return <Globe2 className="h-2.5 w-2.5 shrink-0" />;
    default:
      return <Sparkles className="h-2.5 w-2.5 shrink-0" />;
  }
};

const PrayerPointsHero = memo(function PrayerPointsHero({ previewMode = false, previewData = null }) {
  const { language, t } = useLanguage();
  const [points, setPoints] = useState(previewData || []);
  const [loading, setLoading] = useState(!previewData);
  const [selectedFilter, setSelectedFilter] = useState("All");
  const [copiedId, setCopiedId] = useState(null);
  const [amenedSet, setAmenedSet] = useState(new Set());

  useEffect(() => {
    if (previewMode && previewData) {
      setPoints(previewData);
      setLoading(false);
      return;
    }

    let isMounted = true;
    const fetchPrayerPoints = async () => {
      try {
        const res = await API.get("/prayer-points");
        if (isMounted && res.data?.data) {
          setPoints(res.data.data);
        }
      } catch (err) {
        console.error("Failed to load prayer points in hero:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchPrayerPoints();

    // Auto-refresh every 5 minutes
    const interval = setInterval(fetchPrayerPoints, 5 * 60 * 1000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [previewMode, previewData]);

  const getCategoryLabel = (cat) => {
    if (cat === "All") return language === "ta" ? "அனைத்தும்" : "All";
    if (cat === "Tamil Nadu") return language === "ta" ? "தமிழ்நாடு" : "Tamil Nadu";
    if (cat === "India") return language === "ta" ? "இந்தியா" : "India";
    if (cat === "Global" || cat === "World") return language === "ta" ? "உலகம்" : "World";
    if (cat === "Church") return language === "ta" ? "திருச்சபை" : "Church";
    return t(cat);
  };

  const getItemTitle = (item) => {
    if (!item) return "";
    if (language === "ta") {
      // 1. Dictionary translation if available
      const trans = t(item.title);
      if (trans && trans !== item.title) return trans;
      // 2. Separate Tamil field in database
      if (item.titleTa && item.titleTa.trim()) return item.titleTa.trim();
      // 3. Fallback to existing available content
      return item.title || "";
    }
    // English mode:
    if (item.title && item.title.trim()) return item.title.trim();
    return item.titleTa || "";
  };

  const getItemDescription = (item) => {
    if (!item) return "";
    if (language === "ta") {
      // 1. Dictionary translation if available
      const trans = t(item.description);
      if (trans && trans !== item.description) return trans;
      // 2. Separate Tamil field in database
      if (item.descriptionTa && item.descriptionTa.trim()) return item.descriptionTa.trim();
      // 3. Fallback to existing available content
      return item.description || "";
    }
    // English mode:
    if (item.description && item.description.trim()) return item.description.trim();
    return item.descriptionTa || "";
  };

  // Sort strictly by category priority: Church -> Tamil Nadu -> India -> Global
  const sortedPoints = useMemo(() => {
    if (!Array.isArray(points)) return [];
    return [...points].sort((a, b) => {
      const idxA = CATEGORY_PRIORITY.indexOf(a.category);
      const idxB = CATEGORY_PRIORITY.indexOf(b.category);
      const rankA = idxA === -1 ? 99 : idxA;
      const rankB = idxB === -1 ? 99 : idxB;

      if (rankA !== rankB) return rankA - rankB;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.priority || 0) - (a.priority || 0);
    });
  }, [points]);

  // Filter based on active tab
  const filteredPoints = useMemo(() => {
    if (selectedFilter === "All") return sortedPoints;
    if (selectedFilter === "Global" || selectedFilter === "World") {
      return sortedPoints.filter((item) => item.category === "Global" || item.category === "World");
    }
    return sortedPoints.filter((item) => item.category === selectedFilter);
  }, [sortedPoints, selectedFilter]);

  // Category counts calculated dynamically from the database
  const counts = useMemo(() => {
    return {
      All: sortedPoints.length,
      "Tamil Nadu": sortedPoints.filter((p) => p.category === "Tamil Nadu").length,
      India: sortedPoints.filter((p) => p.category === "India").length,
      World: sortedPoints.filter((p) => p.category === "Global" || p.category === "World").length,
      Global: sortedPoints.filter((p) => p.category === "Global" || p.category === "World").length,
      Church: sortedPoints.filter((p) => p.category === "Church").length,
    };
  }, [sortedPoints]);

  const formatDate = (dateVal) => {
    if (!dateVal) return "";
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return "";
      return d.toLocaleDateString(language === "ta" ? "ta-IN" : "en-IN", {
        month: "short",
        day: "numeric",
      });
    } catch {
      return "";
    }
  };

  const handleShare = async (item) => {
    const title = getItemTitle(item);
    const desc = getItemDescription(item);
    const org = language === "ta" ? "மெத்தடிஸ்ட் தமிழ் திருச்சபை, பாடிகுப்பம்" : "Methodist Tamil Church Padikuppam";
    const motto = language === "ta" ? "ஜெபத்தில் ஒன்றிணைந்து, விசுவாசத்தில் வளர்வோம்." : "United in prayer, growing in faith.";
    const label = language === "ta" ? "ஜெபக் குறிப்பு" : "Prayer Point";

    const shareText = `🙏 ${label}: ${title}\n\n${desc}\n\n${org}\n"${motto}"`;

    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: shareText,
          url: window.location.href,
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(item._id);
      setTimeout(() => setCopiedId(null), 2500);
    } else {
      // Fallback: open WhatsApp directly
      const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleAmen = (id) => {
    setAmenedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handlePrayerRequestClick = (e) => {
    if (e && e.preventDefault) e.preventDefault();

    const targetElement = document.getElementById("prayer-request") || document.getElementById("contact");

    if (targetElement) {
      targetElement.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("openPrayerRequestModal"));
      }, 450);
    } else {
      window.location.href = "/#prayer-request";
    }
  };

  return (
    <div
      className="prayer-points-card group min-w-0 max-w-xl w-full mx-auto lg:mr-0 rounded-2xl sm:rounded-3xl bg-cream p-3.5 sm:p-4 shadow-xl transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-2xl border border-[#54091b]/15 flex flex-col justify-between"
      style={{ minHeight: "360px", color: "#1E293B" }}
    >
      {/* Top Header - Compact Proportions */}
      <div>
        <div className="flex items-center justify-between gap-2 border-b border-[#54091b]/10 pb-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#54091b] text-[#F4EFE7] shadow-xs">
              <HeartHandshake className="h-4 w-4" />
            </div>
            <div>
              <h2
                className="prayer-points-main-heading text-base sm:text-lg font-extrabold tracking-tight leading-none text-[#54091b]"
                style={{ color: "#54091b" }}
              >
                {t("Prayer Requests")}
              </h2>
              <p
                className="text-[10px] sm:text-[11px] font-semibold italic mt-0.5 leading-none text-[#54091b]/80"
                style={{ color: "#54091b" }}
              >
                {t("United in prayer, growing in faith.")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-[#54091b]/10 px-2 py-0.5 text-[10px] font-semibold text-[#54091b]">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#54091b] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#54091b]"></span>
            </span>
            <span>{t("Daily Prayer")}</span>
          </div>
        </div>

        {/* Category Filter Tabs with dynamic counts: All, Tamil Nadu, India, Global, Church */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1 sm:gap-1.5">
          {FILTER_CATEGORIES.map((cat) => {
            const count = counts[cat] || 0;
            const isActive = selectedFilter === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedFilter(cat)}
                type="button"
                className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all duration-150 cursor-pointer ${
                  isActive
                    ? "bg-[#54091b] text-[#F4EFE7] shadow-xs"
                    : "bg-white/80 text-[#54091b] hover:bg-white border border-[#54091b]/15 hover:border-[#54091b]/30"
                }`}
                style={!isActive ? { color: "#54091b" } : undefined}
              >
                {cat !== "All" && getCategoryIcon(cat)}
                <span className="leading-tight">{getCategoryLabel(cat)}</span>
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0 text-[9px] font-bold leading-none ${
                    isActive ? "bg-white/20 text-[#F4EFE7]" : "bg-[#54091b]/10 text-[#54091b]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Area - Scrollable Container (Compact Height) */}
      <div className="mt-2 flex-1 overflow-y-auto space-y-2 pr-1 max-h-[210px] sm:max-h-[230px] scrollbar-thin">
        {loading ? (
          <div className="space-y-2 py-0.5" role="status" aria-label="Loading prayer requests">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="relative overflow-hidden rounded-xl bg-white/90 dark:bg-slate-900/30 p-2.5 sm:p-3 shadow-xs border border-[#54091b]/15 dark:border-[#54091b]/25"
              >
                {/* Smooth Shimmer Glow Layer */}
                <div
                  className="pointer-events-none absolute inset-0 -translate-x-full animate-prayer-shimmer bg-gradient-to-r from-transparent via-white/70 dark:via-white/20 to-transparent"
                  aria-hidden="true"
                />

                {/* Top Row: Title Skeleton & Source/Date Metadata */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="h-3.5 sm:h-4 rounded-md bg-[#54091b]/15 dark:bg-[#54091b]/25 animate-pulse"
                    style={{ width: n === 1 ? "64%" : "52%" }}
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="h-2.5 w-8 rounded-full bg-[#54091b]/10 dark:bg-[#54091b]/20 animate-pulse" />
                    <div className="h-2.5 w-10 rounded bg-[#54091b]/10 dark:bg-[#54091b]/20 animate-pulse" />
                  </div>
                </div>

                {/* Description Skeleton Lines */}
                <div className="mt-2 space-y-1.5">
                  <div className="h-2.5 w-full rounded bg-[#54091b]/10 dark:bg-[#54091b]/15 animate-pulse" />
                  <div
                    className="h-2.5 rounded bg-[#54091b]/10 dark:bg-[#54091b]/15 animate-pulse"
                    style={{ width: n === 1 ? "85%" : "70%" }}
                  />
                </div>

                {/* Bottom Action Bar Skeleton */}
                <div className="mt-2.5 flex items-center justify-between border-t border-[#54091b]/10 dark:border-[#54091b]/15 pt-1.5">
                  <div className="flex items-center gap-1.5 rounded-full px-2 py-0.5 bg-[#54091b]/8 dark:bg-[#54091b]/15 animate-pulse">
                    <div className="h-2.5 w-2.5 rounded-full bg-[#54091b]/20 dark:bg-[#54091b]/30" />
                    <div className="h-2 w-16 sm:w-20 rounded bg-[#54091b]/15 dark:bg-[#54091b]/25" />
                  </div>
                  <div className="h-4 w-10 sm:w-12 rounded-md bg-[#54091b]/8 dark:bg-[#54091b]/15 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredPoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-white/70 p-5 text-center border border-[#54091b]/10 my-2">
            <HeartHandshake className="h-7 w-7 text-[#54091b]/40 mb-1" />
            <h3 className="text-xs font-bold text-[#54091b]">
              {selectedFilter === "Church"
                ? t("No Church prayer points currently scheduled")
                : t("No Prayer Points in this section")}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-600 max-w-xs">
              {t("Let us continue to pray together. New prayer points will be available soon.")}
            </p>
          </div>
        ) : (
          filteredPoints.map((item, idx) => {
            const isAmened = amenedSet.has(item._id);
            const isCopied = copiedId === item._id;

            return (
              <div
                key={item._id || idx}
                className="group/item relative rounded-xl bg-white/95 p-2.5 sm:p-3 shadow-xs border border-[#54091b]/10 transition-all duration-150 hover:border-[#54091b]/30 hover:shadow-sm"
              >
                {/* Top Row: Title on Left, Date & Source on Right (NO individual category tag) */}
                <div className="flex items-start justify-between gap-2">
                  <h4
                    className="prayer-point-title text-xs sm:text-[13px] font-bold leading-snug break-words flex-1 text-[#54091b]"
                    style={{ color: "#54091b" }}
                  >
                    {getItemTitle(item)}
                  </h4>

                  <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
                    {item.sourceUrl && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-semibold text-[#54091b] hover:underline transition-colors"
                        style={{ color: "#54091b" }}
                        title={item.sourceUrl}
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        <span>{t("Source")}</span>
                      </a>
                    )}
                    {item.startDate && formatDate(item.startDate) && (
                      <span className="whitespace-nowrap font-medium text-slate-600" style={{ color: "#475569" }}>
                        {formatDate(item.startDate)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Prayer Description */}
                <p
                  className="mt-1 text-[11px] sm:text-xs leading-relaxed break-words text-[#2D3748]"
                  style={{ color: "#2D3748" }}
                >
                  {getItemDescription(item)}
                </p>

                {/* Prayer Action Bar - Compact & Overflow Safe */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#54091b]/10 pt-1.5">
                  <button
                    type="button"
                    onClick={() => handleAmen(item._id)}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold transition-all duration-150 cursor-pointer ${
                      isAmened
                        ? "bg-[#54091b] text-white shadow-xs"
                        : "bg-[#54091b]/5 text-[#54091b] hover:bg-[#54091b]/10"
                    }`}
                    style={!isAmened ? { color: "#54091b" } : undefined}
                  >
                    {isAmened ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{t("Amen! Joined in Prayer")}</span>
                      </>
                    ) : (
                      <>
                        <HeartHandshake className="h-3 w-3" />
                        <span>{t("I’m Praying (Amen)")}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShare(item)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[#54091b] hover:bg-[#54091b]/10 transition-colors cursor-pointer"
                    style={{ color: "#54091b" }}
                    title={t("Share prayer point via device share or WhatsApp")}
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span className="text-emerald-700 font-semibold">{t("Copied!")}</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3 w-3" />
                        <span>{t("Share")}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Footer Info - Compact Spacing */}
      <div className="mt-2 pt-2 border-t border-[#54091b]/10 flex flex-col sm:flex-row items-center justify-between gap-1.5">
        <span
          className="text-[10px] sm:text-[11px] font-semibold text-center sm:text-left leading-tight text-[#54091b]"
          style={{ color: "#54091b" }}
        >
          {t("Praying for Tamil Nadu, our Nation & the World")}
        </span>

        <button
          type="button"
          onClick={handlePrayerRequestClick}
          className="rounded-full px-3 py-1 text-[11px] font-semibold transition-all duration-150 text-center w-full sm:w-auto bg-[#54091b] text-[#FFFFFF] hover:opacity-90 shadow-xs whitespace-nowrap cursor-pointer"
        >
          {t("Send a Prayer Request")}
        </button>
      </div>
    </div>
  );
});

export default PrayerPointsHero;
