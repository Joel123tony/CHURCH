import { useEffect, useMemo, useState } from "react";
import API from "../../api/axios";
import { toast } from "react-toastify";
import { useConfirm } from "../../context/ConfirmContext";
import "react-toastify/dist/ReactToastify.css";
import {
  FaCalendarAlt,
  FaClock,
  FaEdit,
  FaMapMarkerAlt,
  FaPlus,
  FaList,
  FaTrashAlt,
  FaTimes,
  FaCalendarCheck,
  FaBirthdayCake,
  FaHeart,
  FaSearch,
  FaCheckCircle,
  FaTimesCircle,
  FaFileExcel,
  FaChevronDown,
  FaFilter,
} from "react-icons/fa";
import { Cake, HeartHandshake, PartyPopper, Loader2 } from "lucide-react";

const formatTime12Hour = (value) => {
  if (!value) return "-";

  const [hoursRaw, minutesRaw] = String(value).split(":");
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw);

  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return value;
  }

  const period = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;
  const displayMinutes = String(minutes).padStart(2, "0");

  return `${displayHours}:${displayMinutes} ${period}`;
};

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const getDaysInMonth = (month, year) => {
  if (!month) return 31;
  const m = Number(month);
  if ([4, 6, 9, 11].includes(m)) return 30;
  if (m === 2) {
    if (year) {
      const y = Number(year);
      if (!Number.isNaN(y) && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) {
        return 29;
      }
      return 28;
    }
    return 29;
  }
  return 31;
};

export default function Events() {
  const confirm = useConfirm();
  const [events, setEvents] = useState([]);
  
  // Tabs State
  const [activeTab, setActiveTab] = useState("add"); // "add" | "list"
  const [listFilter, setListFilter] = useState("all"); // "all" | "upcoming" | "completed"

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [venue, setVenue] = useState("Methodist Tamil church Padikuppam");
  const [customVenue, setCustomVenue] = useState("");
  const [editId, setEditId] = useState(null);
  const [loading, setLoading] = useState(false);

  // Celebrations State
  const [celebrations, setCelebrations] = useState([]);
  const [celebrationStats, setCelebrationStats] = useState({ total: 0, birthdays: 0, anniversaries: 0 });
  const [celebrationsLoading, setCelebrationsLoading] = useState(false);
  const [celebrationFilter, setCelebrationFilter] = useState("all"); // "all" | "birthday" | "anniversary"
  const [celebrationSearch, setCelebrationSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [showCelebrationModal, setShowCelebrationModal] = useState(false);
  const [celebrationEditId, setCelebrationEditId] = useState(null);
  const [celebrationForm, setCelebrationForm] = useState({
    type: "birthday",
    name: "",
    husbandName: "",
    wifeName: "",
    includeYear: false,
    day: "",
    month: "",
    year: "",
    date: "",
    customMessage: "",
    isActive: true,
  });
  const [savingCelebration, setSavingCelebration] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);

  // Helper to format celebration display name:
  // Birthday -> Member Name directly
  // Wedding Anniversary -> Mr. [Husband Name] & Mrs. [Wife Name]
  const getCelebrationDisplayName = (item) => {
    if (!item) return "-";
    if (item.type === "birthday") {
      return item.name || "-";
    }
    let h = (item.husbandName || "").trim().replace(/^mr\.?\s+/i, "");
    let w = (item.wifeName || "").trim().replace(/^(mrs|ms)\.?\s+/i, "");
    if ((!h || !w) && item.name) {
      const parts = item.name.split(/\s*&\s*|\s+and\s+/i);
      if (parts.length === 2) {
        h = h || parts[0].replace(/^mr\.?\s+/i, "").trim();
        w = w || parts[1].replace(/^(mrs|ms)\.?\s+/i, "").trim();
      }
    }
    if (h && w) {
      return `Mr. ${h} & Mrs. ${w}`;
    }
    return item.name || "-";
  };

  // Helper to format celebration date strictly in DD/MM (annual recurrence, no year)
  const formatCelebrationDate = (item) => {
    if (!item) return "-";
    const day = item.day ? String(item.day).padStart(2, "0") : "";
    const month = item.month ? String(item.month).padStart(2, "0") : "";
    if (day && month) {
      return `${day}/${month}`;
    }
    if (item.date) {
      const parts = String(item.date).split("T")[0].split("-");
      if (parts.length === 3) {
        return `${parts[2].padStart(2, "0")}/${parts[1].padStart(2, "0")}`;
      }
    }
    return "-";
  };

  // Direct Active / Inactive toggle from Status column
  const handleToggleStatus = async (item) => {
    if (statusUpdatingId) return; // Prevent duplicate requests while an update is in progress
    const newStatus = !item.isActive;
    const displayName = getCelebrationDisplayName(item);

    try {
      setStatusUpdatingId(item._id);
      const res = await API.put(`/celebrations/${item._id}`, { isActive: newStatus });
      if (res.data?.success) {
        setCelebrations((prev) =>
          prev.map((c) => (c._id === item._id ? { ...c, isActive: newStatus } : c))
        );
        toast.success(`"${displayName}" is now ${newStatus ? "Active" : "Inactive"}`);
      }
    } catch (err) {
      console.error("Toggle celebration status error:", err);
      toast.error(err?.response?.data?.message || "Failed to update celebration status");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const fetchCelebrations = async () => {
    try {
      setCelebrationsLoading(true);
      const res = await API.get("/celebrations");
      if (res.data?.success) {
        setCelebrations(res.data.data || []);
        if (res.data.stats) {
          setCelebrationStats(res.data.stats);
        }
      }
    } catch (err) {
      console.error("Fetch celebrations error:", err);
      toast.error(err?.response?.data?.message || "Failed to load celebrations");
    } finally {
      setCelebrationsLoading(false);
    }
  };

  useEffect(() => {
    fetchCelebrations();
  }, []);

  const displayedCelebrations = useMemo(() => {
    return celebrations.filter((c) => {
      if (celebrationFilter !== "all" && c.type !== celebrationFilter) return false;
      if (monthFilter && String(c.month) !== String(monthFilter)) return false;
      if (celebrationSearch.trim()) {
        const q = celebrationSearch.toLowerCase().trim();
        const displayName = getCelebrationDisplayName(c).toLowerCase();
        const matchesName = c.name?.toLowerCase().includes(q) || displayName.includes(q);
        const matchesHusband = c.husbandName?.toLowerCase().includes(q);
        const matchesWife = c.wifeName?.toLowerCase().includes(q);
        const matchesMsg = c.customMessage?.toLowerCase().includes(q);
        if (!matchesName && !matchesHusband && !matchesWife && !matchesMsg) return false;
      }
      return true;
    });
  }, [celebrations, celebrationFilter, monthFilter, celebrationSearch]);

  const handleOpenAddCelebration = () => {
    setCelebrationEditId(null);
    setCelebrationForm({
      type: "birthday",
      name: "",
      husbandName: "",
      wifeName: "",
      includeYear: false,
      day: "",
      month: "",
      year: "",
      date: "",
      customMessage: "",
      isActive: true,
    });
    setShowCelebrationModal(true);
  };

  const handleOpenEditCelebration = (item) => {
    setCelebrationEditId(item._id);

    let itemDay = item.day ? String(item.day) : "";
    let itemMonth = item.month ? String(item.month) : "";
    let itemYear = item.year ? String(item.year) : "";
    let itemIncludeYear = Boolean(item.includeYear);

    if ((!itemDay || !itemMonth) && item.date) {
      const parts = String(item.date).split("T")[0].split("-");
      if (parts.length >= 3) {
        if (!itemYear && itemIncludeYear) itemYear = parts[0];
        if (!itemMonth) itemMonth = String(Number(parts[1]));
        if (!itemDay) itemDay = String(Number(parts[2]));
      }
    }

    let hName = item.husbandName || "";
    let wName = item.wifeName || "";

    if (item.type === "anniversary" && (!hName || !wName) && item.name) {
      const parts = item.name.split(/\s*&\s*|\s+and\s+/i);
      if (parts.length === 2) {
        hName = parts[0].replace(/^mr\.?\s+/i, "").trim();
        wName = parts[1].replace(/^(mrs|ms)\.?\s+/i, "").trim();
      } else {
        hName = item.name.replace(/^mr\.?\s+/i, "").trim();
      }
    }

    setCelebrationForm({
      type: item.type || "birthday",
      name: item.name || "",
      husbandName: hName,
      wifeName: wName,
      includeYear: itemIncludeYear,
      day: itemDay,
      month: itemMonth,
      year: itemYear,
      date: item.date ? item.date.split("T")[0] : "",
      customMessage: item.customMessage || "",
      isActive: item.isActive !== false,
    });
    setShowCelebrationModal(true);
  };

  const handleCelebrationSubmit = async (e) => {
    e.preventDefault();

    if (celebrationForm.type === "birthday") {
      if (!celebrationForm.name.trim()) {
        toast.error("Member name is required");
        return;
      }
    } else {
      if (!celebrationForm.husbandName.trim()) {
        toast.error("Husband's name is required");
        return;
      }
      if (!celebrationForm.wifeName.trim()) {
        toast.error("Wife's name is required");
        return;
      }
    }

    if (!celebrationForm.day || !celebrationForm.month) {
      toast.error(
        celebrationForm.type === "birthday"
          ? "Please select birth day and month"
          : "Please select wedding anniversary day and month"
      );
      return;
    }

    if (celebrationForm.includeYear && celebrationForm.year) {
      const y = Number(celebrationForm.year);
      if (Number.isNaN(y) || y < 1900 || y > 2100) {
        toast.error("Please enter a valid 4-digit year (between 1900 and 2100)");
        return;
      }
    }

    const payload = {
      type: celebrationForm.type,
      name: celebrationForm.name,
      husbandName: celebrationForm.husbandName,
      wifeName: celebrationForm.wifeName,
      includeYear: Boolean(celebrationForm.includeYear),
      day: Number(celebrationForm.day),
      month: Number(celebrationForm.month),
      year:
        celebrationForm.includeYear && celebrationForm.year
          ? Number(celebrationForm.year)
          : null,
      date:
        celebrationForm.includeYear && celebrationForm.year
          ? `${celebrationForm.year}-${String(celebrationForm.month).padStart(2, "0")}-${String(celebrationForm.day).padStart(2, "0")}`
          : `2004-${String(celebrationForm.month).padStart(2, "0")}-${String(celebrationForm.day).padStart(2, "0")}`,
      customMessage: celebrationForm.customMessage,
      isActive: celebrationForm.isActive,
    };

    try {
      setSavingCelebration(true);
      if (celebrationEditId) {
        await API.put(`/celebrations/${celebrationEditId}`, payload);
        toast.success("Celebration updated successfully");
      } else {
        await API.post("/celebrations", payload);
        toast.success(`${celebrationForm.type === "birthday" ? "Birthday" : "Anniversary"} greeting added!`);
      }
      setShowCelebrationModal(false);
      fetchCelebrations();
    } catch (err) {
      console.error("Save celebration error:", err);
      toast.error(err?.response?.data?.message || "Failed to save celebration");
    } finally {
      setSavingCelebration(false);
    }
  };

  const handleDeleteCelebration = async (id, name) => {
    const ok = await confirm({
      title: "Delete Celebration",
      message: `Are you sure you want to delete the celebration for "${name}"?`,
      confirmText: "Delete",
      cancelText: "Cancel",
    });
    if (!ok) return;

    try {
      await API.delete(`/celebrations/${id}`);
      toast.success("Celebration deleted successfully");
      fetchCelebrations();
    } catch (err) {
      console.error("Delete celebration error:", err);
      toast.error(err?.response?.data?.message || "Failed to delete celebration");
    }
  };

  const handleExportCelebrations = async (useFilters = false) => {
    setShowExportMenu(false);

    if (celebrations.length === 0) {
      toast.info("No member celebration records available to export.");
      return;
    }

    if (useFilters && displayedCelebrations.length === 0) {
      toast.info("No celebration records match the selected filters.");
      return;
    }

    try {
      setExportingExcel(true);
      toast.info("Preparing Excel export...");

      const params = {};
      if (useFilters) {
        params.filtered = "true";
        if (celebrationFilter !== "all") params.type = celebrationFilter;
        if (monthFilter) params.month = monthFilter;
        if (celebrationSearch.trim()) params.search = celebrationSearch.trim();
      }

      const response = await API.get("/celebrations/export", {
        params,
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const currentYear = new Date().getFullYear();
      const filename = useFilters
        ? `Member_Celebrations_Filtered_${currentYear}.xlsx`
        : `Member_Celebrations_${currentYear}.xlsx`;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast.success(
        useFilters
          ? `Exported ${displayedCelebrations.length} filtered celebration records!`
          : `Exported all ${celebrations.length} member celebration records!`
      );
    } catch (err) {
      console.error("Export error:", err);
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          toast.error(json.message || "Failed to export Excel file");
          return;
        } catch (_) {}
      }
      toast.error(err?.response?.data?.message || "Failed to export Excel file");
    } finally {
      setExportingExcel(false);
    }
  };

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await API.get("/events");
      setEvents(res.data?.data || []);
    } catch (err) {
      console.error("Fetch events error:", err);
      toast.error(err?.response?.data?.message || "Failed to load events");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const orderedEvents = useMemo(() => {
    return [...events].sort(
      (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
    );
  }, [events]);

  const { upcomingEvents, pastEvents } = useMemo(() => {
    const upcoming = [];
    const past = [];
    const nowExact = Date.now();

    orderedEvents.forEach(eventItem => {
      if (!eventItem.date) return;
      const dateOnly = eventItem.date.split('T')[0];
      const combinedDateTime = new Date(`${dateOnly}T${eventItem.time || '00:00'}:00`);
      
      if (combinedDateTime.getTime() < nowExact) {
        past.push(eventItem);
      } else {
        upcoming.push(eventItem);
      }
    });

    // We might want upcoming events sorted chronologically (soonest first)
    upcoming.sort((a, b) => {
      const dateA = new Date(`${a.date.split('T')[0]}T${a.time || '00:00'}:00`);
      const dateB = new Date(`${b.date.split('T')[0]}T${b.time || '00:00'}:00`);
      return dateA.getTime() - dateB.getTime();
    });

    return { upcomingEvents: upcoming, pastEvents: past };
  }, [orderedEvents]);

  const renderEventCard = (eventItem, index, isPast) => {
    const eventDate = new Date(eventItem.date);
    const isToday = eventDate.toDateString() === new Date().toDateString();
    
    return (
      <div
        key={eventItem._id}
        className={`animate-admin-card-in bg-white rounded-xl shadow-sm border ${isToday ? "border-amber-400" : "border-slate-200"} transition-all duration-300 hover:-translate-y-1 hover:shadow-md flex flex-col`}
        style={{
          animationDelay: `${Math.min(index, 10) * 50}ms`,
        }}
      >
        <div className="p-4 flex-1 flex flex-col">
          <div className="flex justify-between items-start mb-2 gap-2">
            <h2 className={`text-base font-bold line-clamp-2 ${isPast ? "text-slate-500" : "text-[#531B24]"}`}>
              {eventItem.title}
            </h2>
            {isToday ? (
              <span className="shrink-0 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 border border-amber-200">
                Today
              </span>
            ) : isPast ? (
              <span className="shrink-0 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 border border-slate-200">
                Past
              </span>
            ) : (
              <span className="shrink-0 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 border border-emerald-200">
                Upcoming
              </span>
            )}
          </div>

          <div className="space-y-2 mt-auto pt-3 flex-1">
            <p className="flex items-center gap-2 text-[12px] font-medium text-slate-600">
              <FaCalendarAlt className="text-slate-400 shrink-0" />
              <span>{eventDate.toDateString()}</span>
            </p>

            <p className="flex items-center gap-2 text-[12px] font-medium text-slate-600">
              <FaClock className="text-slate-400 shrink-0" />
              <span>{formatTime12Hour(eventItem.time)}</span>
            </p>

            <p className="flex items-start gap-2 text-[12px] font-medium text-slate-600">
              <FaMapMarkerAlt className="text-slate-400 shrink-0 mt-0.5" />
              <span className="line-clamp-2">{eventItem.venue}</span>
            </p>
          </div>

          <div className="mt-4 flex gap-1.5 pt-3 border-t border-slate-100">
            <button
              onClick={() => handleEdit(eventItem)}
              className="flex-1 flex justify-center py-1.5 bg-slate-50 hover:bg-slate-100 text-amber-600 border border-slate-200 rounded text-[11px] font-semibold transition-colors"
            >
              <FaEdit size={12} className="mr-1 mt-[1px]" />
              Edit
            </button>

            <button
              onClick={() => handleDelete(eventItem._id)}
              className="flex-1 flex justify-center py-1.5 bg-slate-50 hover:bg-red-50 text-red-600 border border-slate-200 rounded text-[11px] font-semibold transition-colors"
            >
              <FaTrashAlt size={12} className="mr-1 mt-[1px]" />
              Delete
            </button>
          </div>
        </div>
      </div>
    );
  };

  const resetForm = () => {
    setTitle("");
    setDate("");
    setTime("");
    setVenue("Methodist Tamil church Padikuppam");
    setCustomVenue("");
    setEditId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const finalVenue = venue === "Custom" ? customVenue.trim() : venue;

    if (!title || !date || !time || !finalVenue) {
      toast.error("Please fill all fields");
      return;
    }

    try {
      if (editId) {
        await API.put(`/events/${editId}`, {
          title,
          date,
          time,
          venue: finalVenue,
        });
        toast.success("Event updated successfully");
      } else {
        await API.post("/events", {
          title,
          date,
          time,
          venue: finalVenue,
        });
        toast.success("Event added successfully");
      }

      resetForm();
      fetchEvents();
      setActiveTab("list");
    } catch (err) {
      console.error("Save event error:", err);
      toast.error(
        err?.response?.data?.message || "Server error while saving event"
      );
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: "Delete Event",
      message: "Are you sure you want to delete this event?",
      confirmText: "Delete",
      cancelText: "Cancel",
      isDanger: true,
    });
    if (!ok) return;

    try {
      await API.delete(`/events/${id}`);
      toast.success("Event deleted successfully");
      fetchEvents();
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Delete failed");
    }
  };

  const handleEdit = (eventItem) => {
    setEditId(eventItem._id);
    setTitle(eventItem.title || "");
    setDate(eventItem.date?.split("T")[0] || "");
    setTime(eventItem.time || "");

    const knownVenue = "Methodist Tamil church Padikuppam";
    if (eventItem.venue === knownVenue) {
      setVenue(knownVenue);
      setCustomVenue("");
    } else {
      setVenue("Custom");
      setCustomVenue(eventItem.venue || "");
    }

    setActiveTab("add");
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.info("Editing event");
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 bg-[#F8F6F4] min-h-screen w-full font-sans">
      <div className="max-w-[1200px] mx-auto">
        
        {/* HEADER SECTION */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#531B24] flex items-center gap-2 tracking-tight">
              Events Admin
            </h1>
            <p className="text-sm text-slate-500 mt-1">Manage and schedule church events.</p>
          </div>
          <div className="px-4 py-2 bg-white border border-slate-200 rounded-lg shadow-sm">
            <p className="text-sm font-bold text-slate-700">
              {orderedEvents.length} <span className="font-medium text-slate-500">Total Events</span>
            </p>
          </div>
        </div>

        {/* TABS NAVIGATION */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl shadow-sm border border-slate-200 w-max">
            <button
              onClick={() => { 
                if (activeTab !== "add") resetForm(); 
                setActiveTab("add"); 
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                activeTab === "add" 
                  ? "bg-[#531B24] text-white shadow-md" 
                  : "text-slate-600 hover:bg-slate-50 hover:text-[#531B24]"
              }`}
            >
              {editId !== null ? <FaEdit size={12} /> : <FaPlus size={12} />}
              {editId !== null ? "Edit Event" : "Add Event"}
            </button>
            <button
              onClick={() => { resetForm(); setActiveTab("list"); }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                activeTab === "list" 
                  ? "bg-[#531B24] text-white shadow-md" 
                  : "text-slate-600 hover:bg-slate-50 hover:text-[#531B24]"
              }`}
            >
              <FaList size={12} />
              Events List
            </button>
            <button
              onClick={() => { resetForm(); setActiveTab("celebrations"); }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                activeTab === "celebrations" 
                  ? "bg-[#531B24] text-white shadow-md" 
                  : "text-slate-600 hover:bg-slate-50 hover:text-[#531B24]"
              }`}
            >
              <FaBirthdayCake size={12} />
              Member Celebrations
              {celebrationStats.total > 0 && (
                <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                  activeTab === "celebrations" ? "bg-amber-400 text-slate-900" : "bg-slate-100 text-slate-700"
                }`}>
                  {celebrationStats.total}
                </span>
              )}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <p className="text-slate-500 font-medium">Loading events...</p>
          </div>
        ) : (
          <div className="relative w-full">
            {/* ADD/EDIT TAB */}
            {activeTab === "add" && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden max-w-4xl">
                  <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-slate-800">
                        {editId !== null ? "Edit Event" : "Add New Event"}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">Fill in the event details.</p>
                    </div>
                    {editId !== null && (
                      <button 
                        onClick={() => { resetForm(); setActiveTab("list"); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent"
                      >
                        <FaTimes size={12} /> Cancel Edit
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleSubmit} className="p-5 space-y-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Event Title *</label>
                      <input
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Sunday Morning Service"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Date *</label>
                        <div className="relative">
                          <FaCalendarAlt className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none" />
                          <input
                            type="date"
                            required
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Time *</label>
                        <div className="relative">
                          <FaClock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none" />
                          <input
                            type="time"
                            required
                            value={time}
                            onChange={(e) => setTime(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Venue *</label>
                      <select
                        value={venue}
                        onChange={(e) => setVenue(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50 appearance-none"
                      >
                        <option value="Methodist Tamil church Padikuppam">
                          Methodist Tamil church Padikuppam
                        </option>
                        <option value="Custom">Custom Venue</option>
                      </select>
                    </div>

                    {venue === "Custom" && (
                      <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Custom Venue Details *</label>
                        <input
                          required
                          value={customVenue}
                          onChange={(e) => setCustomVenue(e.target.value)}
                          placeholder="Enter full address of custom venue"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                        />
                      </div>
                    )}

                    <div className="flex justify-end pt-5 border-t border-slate-100">
                      <button
                        type="submit"
                        className="px-6 py-2.5 text-sm font-bold text-white bg-[#531B24] rounded-lg hover:bg-[#40151c] transition-colors shadow-sm flex items-center gap-2"
                      >
                        {editId !== null ? <FaEdit size={14} /> : <FaPlus size={14} />}
                        {editId !== null ? "Save Changes" : "Create Event"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* LIST TAB */}
            {activeTab === "list" && (
              <div className="animate-in fade-in slide-in-from-right-8 duration-500">
                {orderedEvents.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm w-full">
                    <div className="rounded-lg border-2 border-dashed border-slate-200 p-12 text-center text-slate-400 font-medium">
                      No events found. Click "Add Event" to create your first event.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-8">
                    
                    {/* SUB TABS for filtering */}
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                      <button 
                        onClick={() => setListFilter("all")}
                        className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors border ${listFilter === "all" ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}
                      >
                        All ({orderedEvents.length})
                      </button>
                      <button 
                        onClick={() => setListFilter("upcoming")}
                        className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors border ${listFilter === "upcoming" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50"}`}
                      >
                        Upcoming ({upcomingEvents.length})
                      </button>
                      <button 
                        onClick={() => setListFilter("completed")}
                        className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors border ${listFilter === "completed" ? "bg-slate-600 text-white border-slate-600" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}
                      >
                        Completed ({pastEvents.length})
                      </button>
                    </div>

                    {/* UPCOMING EVENTS */}
                    {(listFilter === "all" || listFilter === "upcoming") && upcomingEvents.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 px-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
                          <h3 className="text-sm font-bold text-slate-700 uppercase tracking-widest">
                            Upcoming Events <span className="text-slate-400 normal-case tracking-normal">({upcomingEvents.length})</span>
                          </h3>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          {upcomingEvents.map((e, idx) => renderEventCard(e, idx, false))}
                        </div>
                      </div>
                    )}

                    {/* NO UPCOMING STATE (Only shown if specifically filtering for upcoming and there are none) */}
                    {listFilter === "upcoming" && upcomingEvents.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-slate-400 font-medium text-sm">
                        There are no upcoming events scheduled.
                      </div>
                    )}

                    {/* COMPLETED EVENTS */}
                    {(listFilter === "all" || listFilter === "completed") && pastEvents.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 px-1">
                          <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                          <h3 className="text-sm font-bold text-slate-700 uppercase tracking-widest">
                            Completed / Past Events <span className="text-slate-400 normal-case tracking-normal">({pastEvents.length})</span>
                          </h3>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 opacity-90">
                          {pastEvents.map((e, idx) => renderEventCard(e, idx, true))}
                        </div>
                      </div>
                    )}

                    {/* NO PAST STATE (Only shown if specifically filtering for completed and there are none) */}
                    {listFilter === "completed" && pastEvents.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-slate-400 font-medium text-sm">
                        There are no past events.
                      </div>
                    )}

                  </div>
                )}
              </div>
            )}

            {/* MEMBER CELEBRATIONS TAB */}
            {activeTab === "celebrations" && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
                {/* Header & Action Button */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                      <FaBirthdayCake className="text-[#531B24]" />
                      Member Celebrations
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Manage member birthdays and wedding anniversaries. Dates automatically repeat every year.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 self-start md:self-auto flex-wrap">
                    {/* Export to Excel Button & Options */}
                    <div className="relative inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => handleExportCelebrations(false)}
                        disabled={exportingExcel}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-sm font-semibold transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                        title="Export all saved member celebrations to Excel (.xlsx)"
                      >
                        {exportingExcel ? (
                          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                        ) : (
                          <FaFileExcel className="text-emerald-600 text-base" />
                        )}
                        <span>{exportingExcel ? "Exporting..." : "Export to Excel"}</span>
                      </button>

                      {/* Dropdown toggle for filtered export when filters/search are active */}
                      {(celebrationFilter !== "all" || monthFilter || celebrationSearch.trim()) && (
                        <div className="relative ml-1">
                          <button
                            type="button"
                            onClick={() => setShowExportMenu((prev) => !prev)}
                            disabled={exportingExcel}
                            className="p-2.5 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-50 flex items-center justify-center"
                            title="Export options: All records vs Filtered records"
                          >
                            <FaChevronDown
                              size={10}
                              className={`transition-transform duration-200 ${showExportMenu ? "rotate-180" : ""}`}
                            />
                          </button>

                          {showExportMenu && (
                            <div className="absolute right-0 top-full mt-1.5 w-60 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 animate-in fade-in zoom-in-95 duration-150">
                              <button
                                type="button"
                                onClick={() => handleExportCelebrations(false)}
                                className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer"
                              >
                                <span className="flex items-center gap-2">
                                  <FaFileExcel className="text-emerald-600" />
                                  <span>Export All Records</span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-600 font-bold">
                                  {celebrations.length}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportCelebrations(true)}
                                className="w-full text-left px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50/70 flex items-center justify-between border-t border-slate-100 transition-colors cursor-pointer"
                              >
                                <span className="flex items-center gap-2">
                                  <FaFilter className="text-amber-600" size={10} />
                                  <span>Export Filtered View</span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-[10px] text-amber-800 font-bold">
                                  {displayedCelebrations.length}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={handleOpenAddCelebration}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#531B24] hover:bg-[#6a232e] text-white rounded-lg text-sm font-semibold transition-colors shadow-sm cursor-pointer"
                    >
                      <FaPlus size={12} />
                      Add Celebration
                    </button>
                  </div>
                </div>

                {/* Stat Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Records</p>
                      <p className="text-2xl font-bold text-slate-800 mt-0.5">{celebrationStats.total}</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-700">
                      <FaList className="text-base" />
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider">Birthdays</p>
                      <p className="text-2xl font-bold text-[#531B24] mt-0.5">{celebrationStats.birthdays}</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
                      <Cake className="w-5 h-5 text-amber-600" strokeWidth={2} />
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-rose-700 uppercase tracking-wider">Anniversaries</p>
                      <p className="text-2xl font-bold text-rose-800 mt-0.5">{celebrationStats.anniversaries}</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
                      <HeartHandshake className="w-5 h-5 text-rose-600" strokeWidth={2} />
                    </div>
                  </div>
                </div>

                {/* Filters & Search */}
                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => setCelebrationFilter("all")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors border cursor-pointer ${
                        celebrationFilter === "all"
                          ? "bg-[#531B24] text-white border-[#531B24]"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      All ({celebrations.length})
                    </button>
                    <button
                      onClick={() => setCelebrationFilter("birthday")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors border cursor-pointer ${
                        celebrationFilter === "birthday"
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-amber-800 border-amber-200 hover:bg-amber-50"
                      }`}
                    >
                      <Cake className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                      <span>Birthdays ({celebrations.filter((c) => c.type === "birthday").length})</span>
                    </button>
                    <button
                      onClick={() => setCelebrationFilter("anniversary")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors border cursor-pointer ${
                        celebrationFilter === "anniversary"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-white text-rose-800 border-rose-200 hover:bg-rose-50"
                      }`}
                    >
                      <HeartHandshake className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                      <span>Anniversaries ({celebrations.filter((c) => c.type === "anniversary").length})</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    {/* Month Filter */}
                    <select
                      value={monthFilter}
                      onChange={(e) => setMonthFilter(e.target.value)}
                      className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none bg-slate-50 text-slate-700 font-medium"
                    >
                      <option value="">All Months</option>
                      {monthNames.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>

                    {/* Search */}
                    <div className="relative flex-1 sm:w-56">
                      <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search name..."
                        value={celebrationSearch}
                        onChange={(e) => setCelebrationSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#531B24] bg-slate-50 text-slate-700"
                      />
                    </div>
                  </div>
                </div>

                {/* Celebrations Table */}
                {celebrationsLoading ? (
                  <div className="flex h-48 items-center justify-center bg-white rounded-xl border border-slate-200">
                    <p className="text-slate-500 font-medium text-sm">Loading celebrations...</p>
                  </div>
                ) : displayedCelebrations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center flex flex-col items-center justify-center">
                    <PartyPopper className="w-8 h-8 text-amber-600 mb-2" strokeWidth={2} />
                    <p className="text-slate-700 font-bold text-base">No celebrations found</p>
                    <p className="text-slate-400 text-xs mt-1 max-w-sm mx-auto">
                      {celebrationSearch || celebrationFilter !== "all" || monthFilter
                        ? "Try adjusting your filters or search term."
                        : "Click '+ Add Celebration' to add member birthdays or wedding anniversaries."}
                    </p>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[640px]">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider">
                            <th scope="col" className="px-5 py-3.5">
                              Name
                            </th>
                            <th scope="col" className="px-4 py-3.5 text-center">
                              Celebration Type
                            </th>
                            <th scope="col" className="px-4 py-3.5 text-center">
                              Celebration Date (DD/MM)
                            </th>
                            <th scope="col" className="px-4 py-3.5 text-center">
                              Status
                            </th>
                            <th scope="col" className="px-4 py-3.5 text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {displayedCelebrations.map((item, idx) => {
                            const isBirthday = item.type === "birthday";
                            const displayName = getCelebrationDisplayName(item);
                            const dateStr = formatCelebrationDate(item);
                            const isUpdating = statusUpdatingId === item._id;

                            return (
                              <tr
                                key={item._id}
                                className={`hover:bg-slate-50/80 transition-colors ${
                                  idx % 2 === 1 ? "bg-slate-50/30" : "bg-white"
                                }`}
                              >
                                {/* 1. Name */}
                                <td className="px-5 py-3.5 text-sm font-bold text-slate-800">
                                  <div className="flex flex-col">
                                    <span className="leading-snug">{displayName}</span>
                                    {item.customMessage && (
                                      <span
                                        className="text-[11px] text-slate-400 font-normal italic truncate max-w-xs mt-0.5"
                                        title={item.customMessage}
                                      >
                                        "{item.customMessage}"
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* 2. Celebration Type */}
                                <td className="px-4 py-3.5 whitespace-nowrap text-center">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                      isBirthday
                                        ? "bg-amber-50 text-amber-800 border-amber-200"
                                        : "bg-rose-50 text-rose-800 border-rose-200"
                                    }`}
                                  >
                                    {isBirthday ? (
                                      <Cake className="w-3.5 h-3.5 shrink-0 text-amber-600" strokeWidth={2} />
                                    ) : (
                                      <HeartHandshake className="w-3.5 h-3.5 shrink-0 text-rose-600" strokeWidth={2} />
                                    )}
                                    <span>{isBirthday ? "Birthday" : "Wedding"}</span>
                                  </span>
                                </td>

                                {/* 3. Celebration Date (DD/MM) */}
                                <td className="px-4 py-3.5 whitespace-nowrap text-center text-sm font-semibold text-slate-700">
                                  <div className="inline-flex items-center gap-1.5 font-mono text-xs bg-slate-100/90 text-slate-800 px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs">
                                    <FaCalendarAlt className="text-slate-400 text-xs shrink-0" />
                                    <span>{dateStr}</span>
                                  </div>
                                </td>

                                {/* 4. Status (Direct Click-to-Update Toggle) */}
                                <td className="px-4 py-3.5 whitespace-nowrap text-center">
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleToggleStatus(item)}
                                    title={`Click to switch status to ${item.isActive ? "Inactive" : "Active"}`}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed ${
                                      item.isActive
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300"
                                        : "bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:border-slate-300"
                                    }`}
                                  >
                                    {isUpdating ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />
                                    ) : (
                                      <span
                                        className={`w-2 h-2 rounded-full transition-colors ${
                                          item.isActive
                                            ? "bg-emerald-500 ring-2 ring-emerald-200"
                                            : "bg-slate-400"
                                        }`}
                                      />
                                    )}
                                    <span>{item.isActive ? "Active" : "Inactive"}</span>
                                  </button>
                                </td>

                                {/* Actions (Edit / Delete) */}
                                <td className="px-4 py-3.5 whitespace-nowrap text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditCelebration(item)}
                                      className="p-1.5 text-slate-500 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-amber-200"
                                      title="Edit celebration"
                                    >
                                      <FaEdit size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCelebration(item._id, displayName)}
                                      className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-red-200"
                                      title="Delete celebration"
                                    >
                                      <FaTrashAlt size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Table Footer */}
                    <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
                      <span>
                        Showing <strong className="text-slate-700">{displayedCelebrations.length}</strong> of{" "}
                        <strong className="text-slate-700">{celebrations.length}</strong> celebration records
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Celebrations automatically recur annually in Asia/Kolkata timezone
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ADD / EDIT CELEBRATION MODAL */}
        {showCelebrationModal && (
          <div className="admin-modal-backdrop flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
            <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {celebrationEditId ? "Edit Celebration Record" : "Add Member Celebration"}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Celebrations automatically recur annually in the Asia/Kolkata timezone.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCelebrationModal(false)}
                  className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <FaTimes size={14} />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleCelebrationSubmit} className="mt-4 space-y-4">
                {/* Type Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                    Celebration Type *
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setCelebrationForm((prev) => ({ ...prev, type: "birthday" }))}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        celebrationForm.type === "birthday"
                          ? "border-[#531B24] bg-[#531B24] text-white shadow-sm ring-2 ring-[#531B24]/20"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-white"
                      }`}
                    >
                      <Cake className="w-4 h-4 shrink-0" strokeWidth={2} />
                      <span>Birthday</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCelebrationForm((prev) => ({ ...prev, type: "anniversary" }))}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        celebrationForm.type === "anniversary"
                          ? "border-[#531B24] bg-[#531B24] text-white shadow-sm ring-2 ring-[#531B24]/20"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-white"
                      }`}
                    >
                      <HeartHandshake className="w-4 h-4 shrink-0" strokeWidth={2} />
                      <span>Wedding Anniversary</span>
                    </button>
                  </div>
                </div>

                {/* Conditional Name Fields */}
                {celebrationForm.type === "birthday" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                      Member Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={celebrationForm.name}
                      onChange={(e) => setCelebrationForm((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="e.g. Bro. Samson David"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-slate-50"
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                          Husband's Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={celebrationForm.husbandName}
                          onChange={(e) =>
                            setCelebrationForm((prev) => ({ ...prev, husbandName: e.target.value }))
                          }
                          placeholder="Enter husband's name"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-slate-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                          Wife's Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={celebrationForm.wifeName}
                          onChange={(e) =>
                            setCelebrationForm((prev) => ({ ...prev, wifeName: e.target.value }))
                          }
                          placeholder="Enter wife's name"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-slate-50"
                        />
                      </div>
                    </div>
                    <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5 text-xs text-amber-900 flex items-center justify-between">
                      <span className="font-semibold text-[11px] text-amber-800 uppercase tracking-wide">
                        Client Display:
                      </span>
                      <span className="font-bold text-slate-900">
                        {celebrationForm.husbandName.trim() || celebrationForm.wifeName.trim()
                          ? `Mr. ${celebrationForm.husbandName.trim().replace(/^mr\.?\s+/i, "") || "___"} & Mrs. ${
                              celebrationForm.wifeName.trim().replace(/^(mrs|ms)\.?\s+/i, "") || "___"
                            }`
                          : "Mr. [Husband's Name] & Mrs. [Wife's Name]"}
                      </span>
                    </div>
                  </div>
                )}

                {/* Date of Birth / Anniversary Date with Include Year Toggle */}
                <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                      {celebrationForm.type === "birthday"
                        ? "Date of Birth *"
                        : "Wedding Anniversary Date *"}
                    </label>

                    {/* Include Year Toggle Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={celebrationForm.includeYear}
                      onClick={() =>
                        setCelebrationForm((prev) => ({
                          ...prev,
                          includeYear: !prev.includeYear,
                        }))
                      }
                      className="inline-flex items-center gap-2 group cursor-pointer focus:outline-none"
                    >
                      <span className="text-xs font-semibold text-slate-600 group-hover:text-slate-900 transition-colors">
                        Include Year
                      </span>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                          celebrationForm.includeYear ? "bg-[#531B24]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            celebrationForm.includeYear ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Date Selectors: OFF -> Month & Day | ON -> Month, Day & Year (Optional) */}
                  <div
                    className={`grid gap-2.5 ${
                      celebrationForm.includeYear ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"
                    }`}
                  >
                    {/* Month Selector */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Month *
                      </label>
                      <select
                        required
                        value={celebrationForm.month}
                        onChange={(e) => {
                          const newMonth = e.target.value;
                          setCelebrationForm((prev) => {
                            const maxD = getDaysInMonth(newMonth, prev.year);
                            const adjustedDay =
                              prev.day && Number(prev.day) > maxD ? String(maxD) : prev.day;
                            return { ...prev, month: newMonth, day: adjustedDay };
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-white cursor-pointer font-medium text-slate-800"
                      >
                        <option value="">Select Month</option>
                        {monthNames.map((name, idx) => (
                          <option key={name} value={idx + 1}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Day Selector */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Day *
                      </label>
                      <select
                        required
                        value={celebrationForm.day}
                        onChange={(e) =>
                          setCelebrationForm((prev) => ({ ...prev, day: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-white cursor-pointer font-medium text-slate-800"
                      >
                        <option value="">Select Day</option>
                        {Array.from(
                          { length: getDaysInMonth(celebrationForm.month, celebrationForm.year) },
                          (_, i) => i + 1
                        ).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Year Input (Rendered ONLY when Include Year is ON, optional) */}
                    {celebrationForm.includeYear && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-bold text-slate-600">
                            Year
                          </label>
                          <span className="text-[10px] text-slate-400 font-medium">Optional</span>
                        </div>
                        <input
                          type="number"
                          min="1900"
                          max={new Date().getFullYear() + 1}
                          placeholder="e.g. 1995"
                          value={celebrationForm.year}
                          onChange={(e) =>
                            setCelebrationForm((prev) => ({ ...prev, year: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-white text-slate-800 font-medium placeholder:font-normal placeholder:text-slate-400"
                        />
                      </div>
                    )}
                  </div>

                  {/* Informative Recurrence & Summary Pill */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[11px] text-slate-500">
                    <p className="leading-tight">
                      {celebrationForm.day && celebrationForm.month
                        ? celebrationForm.includeYear && celebrationForm.year
                          ? `Year ${celebrationForm.year} saved for records · Recurs every year on ${celebrationForm.day} ${
                              monthNames[Number(celebrationForm.month) - 1]
                            }`
                          : `Celebration recurs every year on ${celebrationForm.day} ${
                              monthNames[Number(celebrationForm.month) - 1]
                            }`
                        : "Celebration recurs automatically every year on the selected day & month."}
                    </p>
                    {celebrationForm.day && celebrationForm.month && (
                      <span className="font-bold text-[#531B24] bg-[#531B24]/10 border border-[#531B24]/15 px-2 py-0.5 rounded text-[11px] shrink-0">
                        Date: {String(celebrationForm.day).padStart(2, "0")}/
                        {String(celebrationForm.month).padStart(2, "0")}
                        {celebrationForm.includeYear && celebrationForm.year
                          ? `/${celebrationForm.year}`
                          : ""}
                      </span>
                    )}
                  </div>
                </div>

                {/* Custom Message */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                    Custom Greeting / Blessing (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={celebrationForm.customMessage}
                    onChange={(e) => setCelebrationForm((prev) => ({ ...prev, customMessage: e.target.value }))}
                    placeholder="e.g. May the Lord shower you with abundant grace and joy!"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] bg-slate-50"
                  />
                </div>

                {/* Active Toggle */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="celebrationActive"
                    checked={celebrationForm.isActive}
                    onChange={(e) => setCelebrationForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                    className="rounded border-slate-300 text-[#531B24] focus:ring-[#531B24] h-4 w-4"
                  />
                  <label htmlFor="celebrationActive" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Active (Show on website when today matches)
                  </label>
                </div>

                {/* Form Buttons */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCelebrationModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCelebration}
                    className="px-5 py-2 text-xs font-bold text-white bg-[#531B24] hover:bg-[#6a232e] rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {savingCelebration ? "Saving..." : celebrationEditId ? "Update Celebration" : "Add Celebration"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
