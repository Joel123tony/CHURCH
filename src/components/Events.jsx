import React, { useEffect, useState, useRef, useCallback, useMemo, memo } from "react";
import API from "../api/axios";
import { useLanguage } from "../context/LanguageContext";
import CelebrationsCarousel from "./CelebrationsCarousel";
import { PartyPopper, CalendarDays } from "lucide-react";

import {
  FaFire,
  FaCalendarAlt,
  FaClock,
  FaMapMarkerAlt,
  FaChurch,
  FaMusic,
  FaGift,
} from "react-icons/fa";
import { FadeUp, FadeLeft, FadeRight } from "./animations/index.jsx";

/**
 * Format event date and day badge (e.g. "DEC 05 · SATURDAY" or "டிச 05 · சனிக்கிழமை")
 */
export function formatEventDateBadge(dateStr, language = "en") {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return { month: "", day: "", weekday: "", fullBadge: "" };

  const day = String(d.getDate()).padStart(2, "0");

  if (language === "ta") {
    const month = d.toLocaleString("ta-IN", { month: "short" }).replace(".", "").trim();
    const weekday = d.toLocaleString("ta-IN", { weekday: "long" });
    return {
      month,
      day,
      weekday,
      fullBadge: `${month} ${day} · ${weekday}`,
    };
  }

  const month = d.toLocaleString("en-US", { month: "short" }).toUpperCase();
  const weekday = d.toLocaleString("en-US", { weekday: "long" }).toUpperCase();
  return {
    month,
    day,
    weekday,
    fullBadge: `${month} ${day} · ${weekday}`,
  };
}

/**
 * Format 24-hr or custom time to standard 12-hr with AM/PM (e.g. "09:00 AM", "06:00 PM")
 */
export function formatEventTime(timeStr) {
  if (!timeStr || timeStr.toLowerCase() === "tba") return "TBA";
  if (/am|pm/i.test(timeStr)) return timeStr.toUpperCase();

  const parts = timeStr.split(":");
  if (parts.length >= 2) {
    let hours = parseInt(parts[0], 10);
    const minutes = parts[1].padStart(2, "0");
    if (!isNaN(hours)) {
      const ampm = hours >= 12 ? "PM" : "AM";
      hours = hours % 12 || 12;
      return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
    }
  }
  return timeStr;
}

/**
 * Return an appropriate occasion-specific icon based on event title keywords
 */
export function getEventIcon(title = "") {
  const lower = title.toLowerCase();
  if (
    lower.includes("choir") ||
    lower.includes("carol") ||
    lower.includes("music") ||
    lower.includes("song") ||
    lower.includes("praise") ||
    lower.includes("பாடல்") ||
    lower.includes("கீதம்")
  ) {
    return FaMusic;
  }
  if (
    lower.includes("youth") ||
    lower.includes("children") ||
    lower.includes("celebration") ||
    lower.includes("festival") ||
    lower.includes("christmas") ||
    lower.includes("easter") ||
    lower.includes("new year") ||
    lower.includes("கொண்டாட்டம்") ||
    lower.includes("கிறிஸ்துமஸ்")
  ) {
    return FaGift;
  }
  if (
    lower.includes("service") ||
    lower.includes("worship") ||
    lower.includes("fellowship") ||
    lower.includes("prayer") ||
    lower.includes("fasting") ||
    lower.includes("communion") ||
    lower.includes("ஆராதனை") ||
    lower.includes("ஜெபம்") ||
    lower.includes("கூட்டம்")
  ) {
    return FaChurch;
  }
  return FaCalendarAlt;
}

const Events = memo(function Events({ initialEvents, waitForData }) {
  const { language, t } = useLanguage();
  const [eventsData, setEventsData] = useState(() => initialEvents || { featuredEvent: null, upcomingEvents: [] });
  const [loading, setLoading] = useState(() => !initialEvents && waitForData !== false);
  const [celebrations, setCelebrations] = useState([]);
  const [loadingCelebrations, setLoadingCelebrations] = useState(true);

  // Helper to extract day and month in Asia/Kolkata timezone and local timezone
  const getTodayParts = useCallback(() => {
    const now = new Date();
    const kolkataFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "numeric",
      year: "numeric",
    });
    const parts = kolkataFormatter.formatToParts(now);
    const kolkataDay = parseInt(parts.find((p) => p.type === "day")?.value, 10);
    const kolkataMonth = parseInt(parts.find((p) => p.type === "month")?.value, 10);
    const kolkataYear = parseInt(parts.find((p) => p.type === "year")?.value, 10);

    const localDay = now.getDate();
    const localMonth = now.getMonth() + 1;

    return {
      kolkataDay,
      kolkataMonth,
      localDay,
      localMonth,
      dateKey: `${kolkataYear}-${String(kolkataMonth).padStart(2, "0")}-${String(kolkataDay).padStart(2, "0")}`,
    };
  }, []);

  const [currentDateKey, setCurrentDateKey] = useState(() => getTodayParts().dateKey);

  // Load today's celebrations (Asia/Kolkata timezone)
  const fetchCelebrations = useCallback(async () => {
    try {
      const res = await API.get("/celebrations/today");
      if (res.data?.success) {
        setCelebrations(res.data.data || []);
      }
    } catch (err) {
      console.warn("Could not load today's celebrations:", err.message);
    } finally {
      setLoadingCelebrations(false);
    }
  }, []);

  // Filter celebrations that strictly match today's date (month & day) in Asia/Kolkata timezone
  const todaysCelebrations = useMemo(() => {
    if (!celebrations || !Array.isArray(celebrations)) return [];
    const today = getTodayParts();

    return celebrations.filter((c) => {
      if (!c) return false;
      if (c.isActive === false) return false;

      let cMonth = c.month !== undefined && c.month !== null ? Number(c.month) : null;
      let cDay = c.day !== undefined && c.day !== null ? Number(c.day) : null;

      if (cMonth === null || cDay === null) {
        if (c.date) {
          const raw = String(c.date).split("T")[0];
          const dp = raw.split("-").map(Number);
          if (dp.length >= 3) {
            cMonth = dp[1];
            cDay = dp[2];
          }
        }
      }

      if (cMonth === null || cDay === null) return false;

      // Ensure matching strictly by Asia/Kolkata timezone day & month, ignoring stored year
      return cMonth === today.kolkataMonth && cDay === today.kolkataDay;
    });
  }, [celebrations, getTodayParts]);

  const hasCelebrationsToday = !loadingCelebrations && todaysCelebrations.length > 0;

  // Fetch events fallback if not loaded from home aggregate
  const fetchEventsFallback = useCallback(async () => {
    try {
      const res = await API.get("/events");
      if (res.data?.success) {
        const all = res.data.data || [];
        const sorted = [...all].sort((a, b) => new Date(a.date) - new Date(b.date));
        if (sorted.length > 0) {
          setEventsData({
            featuredEvent: sorted[0],
            upcomingEvents: sorted.slice(1),
          });
        } else {
          setEventsData({ featuredEvent: null, upcomingEvents: [] });
        }
      }
    } catch (err) {
      console.warn("Could not fetch events:", err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCelebrations();

    // Check periodically if date changed in Asia/Kolkata or local timezone
    const interval = setInterval(() => {
      const today = getTodayParts();
      if (today.dateKey !== currentDateKey) {
        setCurrentDateKey(today.dateKey);
        fetchCelebrations();
      }
    }, 60 * 1000);

    // Re-check on tab visibilitychange
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        const today = getTodayParts();
        if (today.dateKey !== currentDateKey) {
          setCurrentDateKey(today.dateKey);
          fetchCelebrations();
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchCelebrations, getTodayParts, currentDateKey]);

  useEffect(() => {
    if (initialEvents) {
      setEventsData(initialEvents);
      setLoading(false);
    } else if (waitForData === false) {
      fetchEventsFallback();
    }
  }, [initialEvents, waitForData, fetchEventsFallback]);

  const { featuredEvent: latestEvent, upcomingEvents = [] } = eventsData;

  const featuredBadge = latestEvent ? formatEventDateBadge(latestEvent.date, language) : null;

  if (loading) {
    return (
      <section id="events" className="py-20 text-center bg-[#4D0519] text-[#FDF9F4]">
        <div className="inline-block animate-pulse text-lg font-semibold">
          {t("Loading Events...")}
        </div>
      </section>
    );
  }

  return (
    <section id="events" className="relative py-14 sm:py-20 lg:py-24 overflow-hidden bg-[#4D0519]">
      {/* Subtle Ambient Glow */}
      <div className="absolute top-0 left-0 w-80 h-80 bg-white/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none" />

      {/* Standard Content Container */}
      <div className="relative max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
        {/* Section Header */}
        <FadeUp>
          <div className="mb-6 lg:mb-8">
            <h2 className="text-3xl font-bold text-[#F4EFE7]">
              {t("Events")}
            </h2>
          </div>
        </FadeUp>

        {/* =========================================================================
            LAYER ONE: TODAY'S CELEBRATIONS (Expansive Full-Width Spotlight Card)
            Rendered ONLY when at least one active celebration strictly matches today's date
           ========================================================================= */}
        {hasCelebrationsToday && (
          <div className="mb-8 sm:mb-10 lg:mb-12">
            <FadeUp delay={50}>
              {/* Header: Title + Current Date Badge */}
              <div className="flex items-center justify-between gap-3 mb-3 sm:mb-4">
                <div className="flex items-center gap-2.5">
                  <PartyPopper className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300 shrink-0" strokeWidth={2} />
                  <h3 className="text-xl sm:text-2xl font-bold text-[#FDF9F4] tracking-tight">
                    {t("Today's Celebrations")}
                  </h3>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#FDF9F4] text-xs sm:text-sm font-semibold tracking-wide border border-white/15 shadow-sm">
                  <FaCalendarAlt className="text-amber-300 text-xs shrink-0" />
                  <span>
                    {new Intl.DateTimeFormat(language === "ta" ? "ta-IN" : "en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "numeric",
                      month: "short",
                    }).format(new Date())}
                  </span>
                </span>
              </div>

              {/* Expansive Full-Width Spotlight Carousel Card */}
              <CelebrationsCarousel celebrations={todaysCelebrations} loading={loadingCelebrations} />
            </FadeUp>
          </div>
        )}

        {/* =========================================================================
            LAYER TWO & THREE: TWO-COLUMN EVENTS LAYOUT (Featured Event & Upcoming Events)
           ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* ---------------------------------------------------------------------
              LEFT COLUMN – FEATURED EVENT (Cream-Colored Prominent Card)
             --------------------------------------------------------------------- */}
          <div className="lg:col-span-6 w-full flex flex-col">
            <FadeLeft delay={100}>
              <div className="flex flex-col h-full w-full">
                {/* Heading */}
                <div className="flex items-center gap-2.5 mb-3 sm:mb-4">
                  <FaFire className="text-2xl text-amber-300 shrink-0" />
                  <h3 className="text-xl sm:text-2xl font-bold text-[#FDF9F4] tracking-tight">
                    {t("Featured Event")}
                  </h3>
                </div>

                {latestEvent ? (
                  <div
                    data-testid="featured-card"
                    className="relative rounded-[24px] sm:rounded-3xl p-6 sm:p-7 shadow-xl border border-white/10 bg-[#FDF9F4] transition-all duration-300 hover:shadow-2xl flex flex-col justify-between h-full"
                  >
                    <div>
                      {/* Featured Event Small Pill Badge */}
                      <div className="inline-flex px-3 py-1 rounded-full bg-[#4D0519]/10 text-[#4D0519] text-[10px] sm:text-xs font-extrabold uppercase tracking-widest mb-4">
                        {t("Featured Event")}
                      </div>

                      {/* Main Featured Event Content */}
                      <div className="flex gap-4 sm:gap-5 items-start">
                        {/* Prominent Crimson Calendar Date Badge */}
                        <div className="flex flex-col items-center justify-center bg-[#4D0519] text-white rounded-2xl w-20 h-20 sm:w-22 sm:h-22 shadow-md flex-shrink-0">
                          <span className="text-3xl sm:text-4xl font-extrabold leading-none tracking-tight">
                            {featuredBadge?.day}
                          </span>
                          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-amber-200 mt-1">
                            {featuredBadge?.month}
                          </span>
                        </div>

                        {/* Title and Time */}
                        <div className="flex-1 min-w-0 pt-0.5">
                          <h4 className="text-xl sm:text-2xl font-extrabold text-[#4D0519] leading-tight mb-2 tracking-tight">
                            {t(latestEvent.title)}
                          </h4>
                          <div className="flex items-center gap-2 text-sm sm:text-base font-semibold text-[#374151]">
                            <FaClock className="text-[#4D0519] flex-shrink-0" />
                            <span>{formatEventTime(latestEvent.time)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Venue Location with Separator */}
                    <div className="pt-4 sm:pt-5 mt-5 border-t border-[#4D0519]/12 flex items-center gap-2.5 text-sm sm:text-base text-[#374151] font-medium">
                      <FaMapMarkerAlt className="text-[#4D0519] flex-shrink-0 text-base" />
                      <span className="leading-snug truncate">
                        {t(latestEvent.venue)?.replace(
                          "மெத்தடிஸ்ட் தமிழ் ஆலயம், பாடிகுப்பம்",
                          "மெத்தடிஸ்ட் தமிழ் திருச்சபை, பாடிகுப்பம்"
                        )}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[24px] p-8 text-center text-[#4D0519] bg-[#FDF9F4] shadow-lg border border-[#4D0519]/10 flex flex-col items-center justify-center h-full">
                    <CalendarDays className="w-8 h-8 text-[#4D0519]/50 mb-2" strokeWidth={1.75} />
                    <p className="text-base font-bold text-[#4D0519]">{t("No upcoming events available.")}</p>
                  </div>
                )}
              </div>
            </FadeLeft>
          </div>

          {/* ---------------------------------------------------------------------
              RIGHT COLUMN – UPCOMING EVENTS (Compact Scrollable Pill-Style Cards)
             --------------------------------------------------------------------- */}
          <div className="lg:col-span-6 w-full flex flex-col">
            <FadeRight delay={150}>
              <div className="flex flex-col h-full w-full">
                {/* Heading & Event Count Badge */}
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <div className="flex items-center gap-2.5">
                    <FaCalendarAlt className="text-2xl text-amber-300 shrink-0" />
                    <h3 className="text-xl sm:text-2xl font-bold text-[#FDF9F4] tracking-tight">
                      {t("Upcoming Events")}
                    </h3>
                  </div>

                  <span className="px-3 py-0.5 rounded-full bg-white/10 text-[#FDF9F4] text-xs font-bold border border-white/15 shadow-sm">
                    {upcomingEvents.length}
                  </span>
                </div>

                {/* Compact Vertically Scrollable Container */}
                <div
                  data-testid="upcoming-container"
                  className="max-h-[360px] overflow-y-auto pr-1.5 events-scrollbar space-y-2.5 flex-1"
                >
                  {upcomingEvents.length > 0 ? (
                    upcomingEvents.map((event) => {
                      const badge = formatEventDateBadge(event.date, language);
                      const EventIcon = getEventIcon(event.title);

                      return (
                        <div
                          key={event._id}
                          className="relative overflow-hidden rounded-2xl p-3 sm:p-3.5 shadow-sm hover:shadow-md border border-[#4D0519]/10 hover:border-[#4D0519]/25 transition-all bg-[#FDF9F4] flex items-center justify-between gap-3 group"
                        >
                          {/* Subtle Left Crimson Accent Detail */}
                          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#4D0519]" />

                          {/* Event-Specific Icon Badge */}
                          <div className="w-10 h-10 rounded-xl bg-[#4D0519]/10 text-[#4D0519] flex items-center justify-center shrink-0 ml-1">
                            <EventIcon className="text-lg" />
                          </div>

                          {/* Middle: Date & Day Badge + Event Title */}
                          <div className="flex-1 min-w-0 flex flex-col justify-center">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4D0519]/80 leading-tight mb-0.5">
                              {badge.fullBadge}
                            </span>
                            <h5 className="text-sm sm:text-base font-bold text-slate-900 leading-snug truncate group-hover:text-[#4D0519] transition-colors">
                              {t(event.title)}
                            </h5>
                          </div>

                          {/* Right: Time Pill */}
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#4D0519]/5 text-[11px] font-bold text-[#4D0519] border border-[#4D0519]/10 shrink-0">
                            <FaClock className="text-[10px] text-[#4D0519]/80" />
                            <span>{formatEventTime(event.time)}</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-[24px] p-8 text-center text-[#4D0519] bg-[#FDF9F4] shadow-lg border border-[#4D0519]/10 flex flex-col items-center justify-center h-full">
                      <CalendarDays className="w-8 h-8 text-[#4D0519]/50 mb-2" strokeWidth={1.75} />
                      <p className="text-base font-bold text-[#4D0519]">{t("No upcoming events available.")}</p>
                    </div>
                  )}
                </div>
              </div>
            </FadeRight>
          </div>
        </div>
      </div>
    </section>
  );
});

export default Events;
