import { useEffect, useState } from "react";
import API from "../../api/axios";
import { getStoredUser } from "../../utils/auth";
import {
  FaCalendarAlt,
  FaChurch,
  FaImages,
  FaPrayingHands,
  FaCommentDots,
  FaBookOpen,
} from "react-icons/fa";

export default function Dashboard() {
  const [user, setUser] = useState(getStoredUser());
  const [stats, setStats] = useState(null);

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const res = await API.get("/admin/dashboard");
        setUser(res.data.user);
        setStats(res.data);
      } catch (err) {
        console.error("Dashboard Error:", err.response?.data || err.message);
      }
    };

    loadDashboard();
  }, []);

  const cards = [
    {
      label: "Pastors",
      value: stats?.counts?.pastors,
      icon: FaChurch,
      iconWrap: "bg-emerald-100 text-emerald-700",
    },
    {
      label: "Events",
      value: stats?.counts?.events,
      icon: FaCalendarAlt,
      iconWrap: "bg-amber-100 text-amber-700",
    },
    {
      label: "Gallery",
      value: stats?.counts?.gallery,
      icon: FaImages,
      iconWrap: "bg-sky-100 text-sky-700",
    },
    {
      label: "Prayer Requests",
      value: stats?.counts?.prayerRequests,
      icon: FaPrayingHands,
      iconWrap: "bg-rose-100 text-rose-700",
    },
    {
      label: "Announcements",
      value: stats?.counts?.pastorMessages,
      icon: FaCommentDots,
      iconWrap: "bg-purple-100 text-purple-700",
    },
    {
      label: "Books",
      value: stats?.counts?.books,
      icon: FaBookOpen,
      iconWrap: "bg-teal-100 text-teal-700",
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-6">
      <div className="animate-admin-card-in rounded-2xl sm:rounded-3xl border border-slate-100 bg-white p-4 sm:p-6 shadow-sm sm:shadow-lg max-w-5xl mx-auto w-full">
        <div className="flex flex-col gap-1 sm:gap-2">
          <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">
            Admin Overview
          </p>
          <h1 className="text-xl sm:text-3xl font-bold text-slate-900">
            {user ? `Welcome ${user.username || user.name || "Admin"}` : "Dashboard"}
          </h1>
          <p className="max-w-2xl text-xs sm:text-base text-slate-500">
            Church Admin Dashboard
          </p>
        </div>
      </div>

      {stats?.counts && (
        <div className="max-w-5xl mx-auto w-full">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-6">
            {cards.map((card, index) => {
              const Icon = card.icon;

              return (
                <div
                  key={card.label}
                  className="group animate-admin-card-in flex flex-col justify-between rounded-xl sm:rounded-2xl lg:rounded-3xl border border-slate-100 bg-white p-3 sm:p-4 lg:p-6 shadow-xs sm:shadow-sm hover:shadow-xl transition-all duration-300 ease-in-out hover:-translate-y-1 hover:border-[#54091b]/20 min-h-[92px] sm:min-h-[120px] lg:min-h-[150px]"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <div className="flex items-center justify-between gap-1.5 sm:gap-3">
                    <p className="text-[10px] sm:text-xs lg:text-sm font-bold uppercase tracking-wider text-slate-500 truncate">
                      {card.label}
                    </p>
                    <div className={`flex h-7 w-7 sm:h-9 sm:w-9 lg:h-11 lg:w-11 shrink-0 items-center justify-center rounded-lg sm:rounded-xl lg:rounded-2xl transition-transform duration-300 ease-in-out group-hover:scale-110 group-hover:rotate-3 shadow-xs ${card.iconWrap}`}>
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 lg:w-5 lg:h-5" />
                    </div>
                  </div>

                  <div className="mt-1.5 sm:mt-3 lg:mt-4 flex items-baseline justify-between">
                    <p className="text-xl sm:text-2xl lg:text-4xl font-extrabold text-slate-900 tracking-tight">
                      {card.value ?? 0}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
