import { useEffect, useMemo, useState } from "react";
import API from "../../api/axios";
import { toast } from "react-toastify";
import { useConfirm } from "../../context/ConfirmContext";
import "react-toastify/dist/ReactToastify.css";
import PrayerPointsHero from "../../components/PrayerPointsHero";
import {
  HeartHandshake,
  Plus,
  RefreshCw,
  Eye,
  Sliders,
  Search,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  MapPin,
  Flag,
  Globe2,
  ExternalLink,
  Calendar,
  Sparkles,
  ShieldAlert,
  X,
  Pin,
  ToggleLeft,
  ToggleRight,
  Church,
} from "lucide-react";

export default function PrayerPoints() {
  const confirm = useConfirm();

  const [points, setPoints] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    draft: 0,
    expired: 0,
    church: 0,
    tamilNadu: 0,
    india: 0,
    global: 0,
    adminCount: 0,
    automaticCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");

  // Modals
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: "",
    titleTa: "",
    description: "",
    descriptionTa: "",
    category: "Tamil Nadu",
    sourceUrl: "",
    startDate: new Date().toISOString().split("T")[0],
    expiryDate: "",
    status: "active",
    isPinned: false,
    priority: 0,
  });

  // Settings State
  const [settings, setSettings] = useState({
    automaticFallbackEnabled: true,
    categoryFallback: {
      tamilNadu: true,
      india: true,
      global: true,
    },
    lastRefreshedAt: null,
  });

  // Fetch all prayer points for admin
  const fetchPrayerPoints = async () => {
    try {
      setLoading(true);
      const res = await API.get("/prayer-points/admin/all");
      if (res.data?.success) {
        setPoints(res.data.data || []);
        if (res.data.stats) setStats(res.data.stats);
      }
    } catch (err) {
      console.error("Error fetching admin prayer points:", err);
      toast.error(err?.response?.data?.message || "Failed to load prayer points");
    } finally {
      setLoading(false);
    }
  };

  // Fetch fallback settings
  const fetchSettings = async () => {
    try {
      const res = await API.get("/prayer-points/admin/settings");
      if (res.data?.data) {
        setSettings(res.data.data);
      }
    } catch (err) {
      console.error("Error fetching settings:", err);
    }
  };

  useEffect(() => {
    fetchPrayerPoints();
    fetchSettings();
  }, []);

  // Filtered Points
  const filteredPoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return points.filter((item) => {
      const matchCat =
        categoryFilter === "All" || item.category === categoryFilter;
      const matchStatus =
        statusFilter === "All" || item.status === statusFilter;
      const matchSource =
        sourceFilter === "All" || item.sourceType === sourceFilter;
      const matchSearch =
        !q ||
        (item.title || "").toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q);

      return matchCat && matchStatus && matchSource && matchSearch;
    });
  }, [points, categoryFilter, statusFilter, sourceFilter, search]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormData({
      title: "",
      titleTa: "",
      description: "",
      descriptionTa: "",
      category: "Tamil Nadu",
      sourceUrl: "",
      startDate: new Date().toISOString().split("T")[0],
      expiryDate: "",
      status: "active",
      isPinned: false,
      priority: 0,
    });
    setShowAddEditModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormData({
      title: item.title || "",
      titleTa: item.titleTa || "",
      description: item.description || "",
      descriptionTa: item.descriptionTa || "",
      category: item.category || "Tamil Nadu",
      sourceUrl: item.sourceUrl || "",
      startDate: item.startDate
        ? new Date(item.startDate).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0],
      expiryDate: item.expiryDate
        ? new Date(item.expiryDate).toISOString().split("T")[0]
        : "",
      status: item.status || "active",
      isPinned: Boolean(item.isPinned),
      priority: item.priority || 0,
    });
    setShowAddEditModal(true);
  };

  // Save Add/Edit
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error("Please enter a prayer title");
      return;
    }
    if (!formData.description.trim()) {
      toast.error("Please enter a prayer description");
      return;
    }

    try {
      setIsSubmitting(true);
      if (editingItem) {
        // Update
        const res = await API.put(
          `/prayer-points/admin/${editingItem._id}`,
          formData
        );
        if (res.data?.success) {
          toast.success("Prayer point updated successfully");
          setShowAddEditModal(false);
          fetchPrayerPoints();
        }
      } else {
        // Create
        const res = await API.post("/prayer-points/admin", formData);
        if (res.data?.success) {
          toast.success("Prayer point added successfully");
          setShowAddEditModal(false);
          fetchPrayerPoints();
        }
      }
    } catch (err) {
      console.error("Error saving prayer point:", err);
      const errMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (Array.isArray(err?.response?.data?.errors)
          ? err.response.data.errors.join(", ")
          : null) ||
        "Failed to save prayer point";
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete
  const handleDelete = async (id, title) => {
    const isConfirmed = await confirm({
      title: "Delete Prayer Point?",
      message: `Are you sure you want to delete "${title}"? This action cannot be undone.`,
      confirmText: "Delete",
      cancelText: "Cancel",
    });

    if (!isConfirmed) return;

    try {
      const res = await API.delete(`/prayer-points/admin/${id}`);
      if (res.data?.success) {
        toast.success("Prayer point deleted successfully");
        setPoints((prev) => prev.filter((p) => p._id !== id));
      }
    } catch (err) {
      console.error("Error deleting prayer point:", err);
      toast.error(err?.response?.data?.message || "Failed to delete prayer point");
    }
  };

  // Quick Toggle Status
  const handleToggleStatus = async (item) => {
    const nextStatus = item.status === "active" ? "draft" : "active";
    try {
      const res = await API.patch(`/prayer-points/admin/${item._id}/status`, {
        status: nextStatus,
      });
      if (res.data?.success) {
        toast.success(`Status updated to ${nextStatus}`);
        setPoints((prev) =>
          prev.map((p) => (p._id === item._id ? { ...p, status: nextStatus } : p))
        );
      }
    } catch (err) {
      toast.error("Failed to update status");
    }
  };

  // Approve / Reject
  const handleApproveReject = async (id, action) => {
    try {
      const res = await API.patch(`/prayer-points/admin/${id}/approve`, {
        action,
      });
      if (res.data?.success) {
        toast.success(`Prayer point ${action}d successfully`);
        fetchPrayerPoints();
      }
    } catch (err) {
      toast.error(`Failed to ${action} prayer point`);
    }
  };

  // Manual Trigger Refresh
  const handleManualRefresh = async () => {
    try {
      setIsRefreshing(true);
      const res = await API.post("/prayer-points/admin/refresh");
      if (res.data?.success) {
        toast.success("Daily prayer points refreshed successfully");
        fetchPrayerPoints();
        fetchSettings();
      }
    } catch (err) {
      toast.error("Failed to refresh prayer points");
    } finally {
      setIsRefreshing(false);
    }
  };

  // Save Settings
  const handleSaveSettings = async () => {
    try {
      setIsSubmitting(true);
      const res = await API.patch("/prayer-points/admin/settings", settings);
      if (res.data?.success) {
        toast.success("Settings saved successfully");
        setShowSettingsModal(false);
      }
    } catch (err) {
      toast.error("Failed to save settings");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#54091b] text-white shadow-sm">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Prayer Points Management
              </h1>
              <p className="text-sm text-slate-500">
                Manage hero prayer topics, approve suggestions, and configure automatic fallback.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-[#54091b]" : ""}`} />
            <span>Sync Daily Topics</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Sliders className="h-4 w-4" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#54091b]/30 bg-[#54091b]/5 px-3.5 py-2 text-sm font-semibold text-[#54091b] shadow-sm hover:bg-[#54091b]/10 transition-colors cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            <span>Preview Card</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 rounded-xl bg-[#54091b] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#6a0c22] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Prayer Point</span>
          </button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-slate-900">{stats.total || points.length}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Active</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-emerald-600">{stats.active}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-purple-700 uppercase tracking-wider">Church</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-purple-700">{stats.church || 0}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-[#54091b] uppercase tracking-wider">Tamil Nadu</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-[#54091b]">{stats.tamilNadu}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">India</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-amber-700">{stats.india}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wider">Global</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-teal-700">{stats.global}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200">
          <p className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">Auto Fallback</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-indigo-600">{stats.automaticCount}</p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prayer title or description..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#54091b] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter */}
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {["All", "Church", "Tamil Nadu", "India", "Global"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  categoryFilter === cat
                    ? "bg-white text-[#54091b] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="pending">Pending</option>
            <option value="expired">Expired</option>
          </select>

          {/* Source Filter */}
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="All">All Sources</option>
            <option value="admin">Admin Created</option>
            <option value="automatic">Automatic Fallback</option>
          </select>
        </div>
      </div>

      {/* Prayer Points Table / Cards */}
      <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center">
            <RefreshCw className="h-8 w-8 animate-spin text-[#54091b] mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-600">Loading prayer points...</p>
          </div>
        ) : filteredPoints.length === 0 ? (
          <div className="py-16 text-center">
            <HeartHandshake className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-bold text-slate-800">No prayer points found</p>
            <p className="text-sm text-slate-500 mt-1">
              {search || categoryFilter !== "All" || statusFilter !== "All"
                ? "Try adjusting your search or filters."
                : "Click 'Add Prayer Point' above to create one."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPoints.map((item) => {
              const isExpired =
                item.expiryDate && new Date(item.expiryDate) < new Date();

              return (
                <div
                  key={item._id}
                  className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  {/* Left Info */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Category Badge */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          item.category === "Church"
                            ? "bg-purple-100 text-purple-900"
                            : item.category === "Tamil Nadu"
                            ? "bg-[#54091b]/10 text-[#54091b]"
                            : item.category === "India"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-teal-100 text-teal-900"
                        }`}
                      >
                        {item.category === "Church" ? (
                          <Church className="h-3 w-3" />
                        ) : item.category === "Tamil Nadu" ? (
                          <MapPin className="h-3 w-3" />
                        ) : item.category === "India" ? (
                          <Flag className="h-3 w-3" />
                        ) : (
                          <Globe2 className="h-3 w-3" />
                        )}
                        <span>{item.category}</span>
                      </span>

                      {/* Source Type Badge */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.sourceType === "admin"
                            ? "bg-purple-100 text-purple-900"
                            : "bg-blue-100 text-blue-900"
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{item.sourceType === "admin" ? "Admin" : "Automatic"}</span>
                      </span>

                      {/* Status Badge */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          item.status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.status === "draft"
                            ? "bg-slate-200 text-slate-700"
                            : item.status === "expired" || isExpired
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        <span className="capitalize">{item.status}</span>
                      </span>

                      {item.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-bold">
                          <Pin className="h-2.5 w-2.5" /> Pinned
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h3>

                    {/* Description */}
                    <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>

                    {/* Meta info row */}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-1">
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#54091b] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Source Citation</span>
                        </a>
                      )}

                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        <span>
                          Start:{" "}
                          {new Date(item.startDate || item.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </span>

                      {item.expiryDate && (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            isExpired ? "text-rose-600 font-semibold" : ""
                          }`}
                        >
                          <span>
                            Expires:{" "}
                            {new Date(item.expiryDate).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 self-end lg:self-center shrink-0">
                    {/* Approve / Reject buttons for automatic or pending points */}
                    {item.sourceType === "automatic" && item.status !== "active" && (
                      <button
                        type="button"
                        onClick={() => handleApproveReject(item._id, "approve")}
                        title="Approve & Activate"
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-emerald-100 transition-colors"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                    )}

                    {/* Quick Active / Draft Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(item)}
                      title={`Toggle ${item.status === "active" ? "Draft" : "Active"}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      {item.status === "active" ? (
                        <>
                          <ToggleRight className="h-4 w-4 text-emerald-600" />
                          <span>Deactivate</span>
                        </>
                      ) : (
                        <>
                          <ToggleLeft className="h-4 w-4 text-slate-400" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>

                    {/* Edit */}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(item)}
                      title="Edit Prayer Point"
                      className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-slate-200 text-slate-600 hover:text-[#54091b] hover:border-[#54091b]/40 hover:bg-[#54091b]/5 transition-colors"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => handleDelete(item._id, item.title)}
                      title="Delete Prayer Point"
                      className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =========================================================
          ADD / EDIT MODAL
         ========================================================= */}
      {showAddEditModal && (
        <div className="admin-modal-backdrop flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  {editingItem ? "Edit Prayer Point" : "Add Prayer Point"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Admin prayer points receive highest priority on the homepage hero section.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddEditModal(false)}
                className="h-8 w-8 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
              {/* Category / Scope */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Category / Scope <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: "Church", label: "Church", icon: Church, badge: "Admin-managed" },
                    { id: "Tamil Nadu", label: "Tamil Nadu", icon: MapPin },
                    { id: "India", label: "India", icon: Flag },
                    { id: "Global", label: "Global", icon: Globe2 },
                  ].map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = formData.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, category: cat.id }))}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 sm:py-3 text-xs font-bold transition-all duration-150 cursor-pointer text-center ${
                          isSelected
                            ? "border-[#54091b] bg-[#54091b] text-white shadow-sm ring-2 ring-[#54091b]/20"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-white hover:border-[#54091b]/30"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon className={`h-3.5 w-3.5 ${isSelected ? "text-white" : "text-[#54091b]"}`} />
                          <span>{cat.label}</span>
                        </div>
                        {cat.badge && (
                          <span className={`text-[9px] font-semibold px-1.5 py-0.2 rounded-full ${
                            isSelected ? "bg-white/20 text-[#F4EFE7]" : "bg-amber-100 text-amber-800"
                          }`}>
                            {cat.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prayer Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Prayer Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Enter prayer title"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#54091b] focus:ring-1 focus:ring-[#54091b] focus:outline-none transition-colors"
                />
              </div>

              {/* Prayer Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Prayer Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Enter prayer description"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#54091b] focus:ring-1 focus:ring-[#54091b] focus:outline-none transition-colors"
                />
              </div>

              {/* Source URL */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Source / Verification URL <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="url"
                  value={formData.sourceUrl}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, sourceUrl: e.target.value }))
                  }
                  placeholder="https://example.gov.in/report"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-[#54091b] focus:outline-none"
                />
              </div>

              {/* Dates & Status Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Start Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-[#54091b] focus:outline-none"
                  />
                </div>

                {/* Expiry Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Expiry Date <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="date"
                    value={formData.expiryDate}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, expiryDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-[#54091b] focus:outline-none"
                  />
                </div>

                {/* Status */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, status: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#54091b] focus:outline-none"
                  >
                    <option value="active">Active (Visible)</option>
                    <option value="draft">Draft (Hidden)</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
              </div>

              {/* Pin Checkbox */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isPinned"
                  checked={formData.isPinned}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, isPinned: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#54091b] focus:ring-[#54091b]"
                />
                <label htmlFor="isPinned" className="text-xs font-semibold text-slate-700 cursor-pointer">
                  Pin to top of its category
                </label>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddEditModal(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-[#54091b] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#6a0c22] transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : editingItem ? "Save Changes" : "Create Prayer Point"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          LIVE CARD PREVIEW MODAL
         ========================================================= */}
      {showPreviewModal && (
        <div className="admin-modal-backdrop flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Homepage Hero Card Preview
                </h3>
                <p className="text-xs text-slate-500">
                  This is exactly how the card appears on the church homepage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="h-8 w-8 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Simulated Hero Section Background */}
            <div className="mt-4 rounded-2xl bg-[#54091b] p-6 shadow-inner flex justify-center">
              <div className="w-full max-w-lg">
                <PrayerPointsHero
                  previewMode={true}
                  previewData={points.filter((p) => p.status === "active")}
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          SETTINGS MODAL
         ========================================================= */}
      {showSettingsModal && (
        <div className="admin-modal-backdrop flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Prayer Points Settings
                </h3>
                <p className="text-xs text-slate-500">
                  Configure automatic fallback when admin has not added points.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="h-8 w-8 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Global Automatic Fallback */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Automatic Fallback
                  </h4>
                  <p className="text-xs text-slate-500">
                    Show verified fallback topics when category has no admin points.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      automaticFallbackEnabled: !prev.automaticFallbackEnabled,
                    }))
                  }
                  className="cursor-pointer"
                >
                  {settings.automaticFallbackEnabled ? (
                    <ToggleRight className="h-7 w-7 text-emerald-600" />
                  ) : (
                    <ToggleLeft className="h-7 w-7 text-slate-400" />
                  )}
                </button>
              </div>

              {/* Per-Category Toggles */}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Category Independent Fallbacks:
                </p>

                {[
                  { key: "tamilNadu", label: "Tamil Nadu Fallback" },
                  { key: "india", label: "India Fallback" },
                  { key: "global", label: "Global Fallback" },
                ].map(({ key, label }) => (
                  <div
                    key={key}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <span className="text-xs font-semibold text-slate-800">{label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          categoryFallback: {
                            ...prev.categoryFallback,
                            [key]: !prev.categoryFallback?.[key],
                          },
                        }))
                      }
                      className="cursor-pointer"
                    >
                      {settings.categoryFallback?.[key] ? (
                        <ToggleRight className="h-6 w-6 text-emerald-600" />
                      ) : (
                        <ToggleLeft className="h-6 w-6 text-slate-400" />
                      )}
                    </button>
                  </div>
                ))}
              </div>

              {settings.lastRefreshedAt && (
                <p className="text-[11px] text-slate-400 text-center">
                  Last automated refresh:{" "}
                  {new Date(settings.lastRefreshedAt).toLocaleString("en-IN")}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={isSubmitting}
                  className="rounded-xl bg-[#54091b] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#6a0c22]"
                >
                  {isSubmitting ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
