import React, { memo } from "react";
import { useLanguage } from "../context/LanguageContext";
import PrayerPointsHero from "./PrayerPointsHero";
import ErrorBoundary from "./ErrorBoundary";

const Hero = memo(function Hero() {
  const { t } = useLanguage();

  return (
    <section id="hero" className="py-16 text-white bg-[#54091b]">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-2">
        <div className="min-w-0">
          <h1 className="mb-6 leading-tight text-4xl sm:text-5xl font-bold text-[#F4EFE7] break-words">
            {t("MTC Padikuppam")}
          </h1>

          <p className="leading-8 text-base sm:text-lg text-[#F4EFE7] break-words">
            {t("MTC Padikuppam (Methodist Tamil Church) serves the local community through Christ-centered worship, prayer, and sound biblical teaching. We are committed to making disciples through spiritual growth, meaningful fellowship, and regular Bible study. Our church actively reaches out to the community through various outreach ministries, sharing God's love in practical ways and supporting those in need. Together, we seek to grow in faith, build strong families, and live as faithful followers of Christ, rooted in grace and truth.")}
          </p>
        </div>

        <ErrorBoundary>
          <PrayerPointsHero />
        </ErrorBoundary>
      </div>
    </section>
  );
});

export default Hero;
