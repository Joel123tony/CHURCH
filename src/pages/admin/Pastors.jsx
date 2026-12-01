import { useState, useEffect, useMemo, useCallback } from "react";
import {
  FaCamera,
  FaCalendarAlt,
  FaCloudUploadAlt,
  FaEdit,
  FaEye,
  FaImage,
  FaPlus,
  FaStar,
  FaTimes,
  FaTrashAlt,
  FaFileExcel,
  FaUsers,
  FaCheckCircle,
  FaSpinner,
  FaInfoCircle
} from "react-icons/fa";
import API from "../../api/axios";
import { toast } from "react-toastify";
import { useConfirm } from "../../context/ConfirmContext";
import { getFallbackAvatar, handleImageError } from "../../utils/avatarFallback";
import Cropper from "react-easy-crop";
import { getCroppedImgFile } from "../../utils/cropImage";
import "react-toastify/dist/ReactToastify.css";

const defaultForm = {
  name: "",
  bio: "",
  education: "",
  church: "Methodist Tamil Church Padikuppam",
  email: "",
  phone: "",
};

const educationOptions = [
  "B.Th (Bachelor of Theology)",
  "B.D (Bachelor of Divinity)",
  "M.Div (Master of Divinity)",
  "M.Th (Master of Theology)",
  "D.Min (Doctor of Ministry)",
  "Ph.D Theology",
  "Dip.Th (Diploma in Theology)",
  "B.A Theology",
  "M.A Theology",
  "Other",
];

// Compression is now handled on the backend
const normalizeEducationSelection = (education) => {
  const items = Array.isArray(education)
    ? education
    : typeof education === "string" && education.trim()
      ? education.includes(",")
        ? education
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
        : [education.trim()]
      : [];

  const selected = items.filter((item) => educationOptions.includes(item));
  const custom = items.find((item) => item && !educationOptions.includes(item));

  return {
    educations: selected.length ? selected : [""],
    customEducation: custom || "",
  };
};

import CompressionBadge from "../../components/CompressionBadge";

export default function Pastors() {
  const confirm = useConfirm();
  const [pastors, setPastors] = useState([]);
  const [view, setView] = useState("add");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(defaultForm);
  const [editId, setEditId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedPastor, setSelectedPastor] = useState(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [uploadStage, setUploadStage] = useState("idle"); // idle, processing, done, error
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStats, setUploadStats] = useState(null);
  const [uploadMeta, setUploadMeta] = useState(null);
  const [existingImage, setExistingImage] = useState(null);

  const [educations, setEducations] = useState([""]);
  const [customEducation, setCustomEducation] = useState("");
  const [servicePeriods, setServicePeriods] = useState([{ role: "Pastor", joinedYear: "", endYear: "" }]);

  // Crop states
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [isCropping, setIsCropping] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const fetchPastors = async () => {
    try {
      setLoading(true);

      const res = await API.get("/pastors");
      const data = Array.isArray(res.data)
        ? res.data
        : res.data?.data || res.data?.pastors || [];

      setPastors(data);
    } catch (err) {
      console.error("Fetch pastors error:", err);
      toast.error("Failed to load pastors");
      setPastors([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPastors();
  }, []);

  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  const sortedPastors = useMemo(() => {
    return [...pastors].sort((a, b) => {
      if (a?.isCurrent && !b?.isCurrent) return -1;
      if (!a?.isCurrent && b?.isCurrent) return 1;

      const aYear = Number(a?.joinedYear || 0);
      const bYear = Number(b?.joinedYear || 0);

      return bYear - aYear;
    });
  }, [pastors]);

  const filteredPastors = useMemo(() => {
    const query = search.toLowerCase();

    return sortedPastors.filter((p) => {
      const name = (p?.name || "").toLowerCase();
      const role = (p?.role || "").toLowerCase();
      const church = (p?.church || "").toLowerCase();
      const yearText = String(p?.joinedYear || "").toLowerCase();

      const matchesSearch =
        name.includes(query) ||
        role.includes(query) ||
        church.includes(query) ||
        yearText.includes(query);


      return matchesSearch;
    });
  }, [search, sortedPastors]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleImageDrop = useCallback(async (acceptedFiles) => {
    const selected = acceptedFiles?.[0];
    if (!selected) return;

    if (!selected.type?.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }

    try {
      // Setup meta for UI
      const originalSize = selected.size || 0;
      const ext = selected.name.split('.').pop()?.toUpperCase() || "IMAGE";
      const estimatedRatio = 0.35;
      const estimatedCompressedSize = originalSize * estimatedRatio;
      const estimatedSavings = originalSize - estimatedCompressedSize;

      setUploadMeta({ originalSize, ext, estimatedCompressedSize, estimatedSavings, name: selected.name });
      setPreview(URL.createObjectURL(selected));
      setUploadStage("processing");
      setUploadProgress(0);

      const formData = new FormData();
      formData.append("file", selected);
      formData.append("folder", "mtc-padikuppam/pastors/profile-images");

      const res = await API.post("/upload/image", formData, {
        timeout: 5 * 60 * 1000,
        onUploadProgress: (event) => {
          if (event.total) {
            setUploadProgress(Math.min(99, Math.round((event.loaded * 100) / event.total)));
          }
        }
      });
      const data = res.data;

      setUploadProgress(100);
      setUploadStage("done");
      setFile(data.url);
      setUploadStats(data);
      
      setTimeout(() => {
        setUploadStage("idle");
        setUploadProgress(0);
      }, 3000);
    } catch (err) {
      console.error(err);
      setUploadStage("error");
      toast.error("Failed to upload image");
    }
  }, []);

  const [isDragActive, setIsDragActive] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImageDrop(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleImageDrop(Array.from(e.target.files));
    }
  };

  const uploadImage = async () => {
    if (!file) return null;
    
    if (typeof file === "string") {
      // Preserve public_id and R2 keys if uploaded in this session or unchanged
      if (uploadStats && uploadStats.url === file) {
        return {
          url: uploadStats.url,
          public_id: uploadStats.public_id || "",
          originalUrl: uploadStats.originalUrl || "",
          originalKey: uploadStats.originalKey || "",
          optimizedUrl: uploadStats.optimizedUrl || uploadStats.url || "",
          optimizedKey: uploadStats.optimizedKey || uploadStats.public_id || "",
        };
      }
      if (existingImage && existingImage.url === file) {
        return {
          url: existingImage.url,
          public_id: existingImage.public_id || "",
          originalUrl: existingImage.originalUrl || "",
          originalKey: existingImage.originalKey || "",
          optimizedUrl: existingImage.optimizedUrl || existingImage.url || "",
          optimizedKey: existingImage.optimizedKey || existingImage.public_id || "",
        };
      }
      return { url: file, public_id: "" };
    }

    const data = new FormData();
    data.append("file", file);
    data.append("folder", "pastors");

    const res = await API.post("/upload/image", data);

    return {
      url: res.data?.url || "",
      public_id: res.data?.public_id || "",
      originalUrl: res.data?.originalUrl || "",
      originalKey: res.data?.originalKey || "",
      optimizedUrl: res.data?.optimizedUrl || res.data?.url || "",
      optimizedKey: res.data?.optimizedKey || res.data?.public_id || "",
    };
  };

  const resetForm = () => {
    setForm(defaultForm);
    setEditId(null);
    setFile(null);
    setPreview(null);
    setUploadStats(null);
    setUploadMeta(null);
    setExistingImage(null);
    setUploadStage("idle");
    setEducations([""]);
    setCustomEducation("");
    setServicePeriods([{ role: "Pastor", joinedYear: "", endYear: "" }]);
    setShowImagePreview(false);
    setIsCropping(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      for (const sp of servicePeriods) {
        const joinedYear = Number(sp.joinedYear);
        const leftYear = sp.endYear ? Number(sp.endYear) : null;
        if (!Number.isFinite(joinedYear)) {
          toast.error("Joined year is required for all service periods");
          return;
        }
        if (sp.endYear && !Number.isFinite(leftYear)) {
          toast.error("End year must be a valid number");
          return;
        }
      }

      const image = await uploadImage();

      const payload = {
        name: form.name,
        bio: form.bio,
        joinedYear: Number(servicePeriods[0]?.joinedYear),
        leftYear: servicePeriods[0]?.endYear ? Number(servicePeriods[0]?.endYear) : null,
        serviceHistory: servicePeriods.map(sp => ({
          role: sp.role || "Pastor",
          joinedYear: Number(sp.joinedYear),
          leftYear: sp.endYear ? Number(sp.endYear) : null
        })),
        education: [
          ...educations.filter((value) => value && value !== "Other"),
          ...(customEducation ? [customEducation] : []),
        ],
        church: form.church,
        email: form.email,
        number: form.phone,
        image: image?.url ? {
          url: image.url,
          public_id: image.public_id || "",
          ...(image.originalUrl ? { originalUrl: image.originalUrl } : {}),
          ...(image.originalKey ? { originalKey: image.originalKey } : {}),
          ...(image.optimizedUrl ? { optimizedUrl: image.optimizedUrl } : {}),
          ...(image.optimizedKey ? { optimizedKey: image.optimizedKey } : {}),
        } : null
      };

      if (editId) {
        await API.put(`/pastors/${editId}`, payload);
        toast.success("Pastor updated successfully");
      } else {
        await API.post("/pastors", payload);
        toast.success("Pastor added successfully");
      }

      resetForm();
      fetchPastors();
      setView("list");
    } catch (err) {
      console.error("Pastor submit error:", err);
      
      let errorMsg = err?.response?.data?.message || err?.message || "Operation failed";
      
      // If there are detailed validation errors from Zod, append them
      if (err?.response?.data?.errors && Array.isArray(err.response.data.errors)) {
        const details = err.response.data.errors.map(e => e.message).join(", ");
        errorMsg = `${errorMsg}: ${details}`;
      }
      
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (p) => {
    setEditId(p?._id);

    const { educations: nextEducations, customEducation: nextCustomEducation } =
      normalizeEducationSelection(p?.education);

    setForm({
      name: p?.name || "",
      bio: p?.bio || "",
      church: p?.church || "",
      email: p?.email || "",
      phone: p?.number ?? p?.phone ?? "",
    });

    if (p?.serviceHistory && p.serviceHistory.length > 0) {
      setServicePeriods(p.serviceHistory.map(sh => ({
        role: sh.role || "Pastor",
        joinedYear: sh.joinedYear || "",
        endYear: sh.leftYear || ""
      })));
    } else {
      setServicePeriods([{
        role: p?.role || "Pastor",
        joinedYear: p?.joinedYear || "",
        endYear: p?.leftYear ?? p?.endYear ?? ""
      }]);
    }

    setEducations(nextEducations);
    setCustomEducation(nextCustomEducation);
    setFile(p?.image?.url || null);
    setExistingImage(p?.image || null);
    setUploadStats(null);
    setUploadMeta(null);
    setUploadStage("idle");
    setPreview(p?.image?.url || null);
    toast.info("Editing pastor");
    setView("add");
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: "Delete Pastor",
      message: "Are you sure you want to delete this pastor profile?",
      confirmText: "Delete",
      cancelText: "Cancel",
      isDanger: true,
    });
    if (!ok) return;

    try {
      await API.delete(`/pastors/${id}`);
      toast.success("Pastor deleted successfully");
      fetchPastors();
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Delete failed");
    }
  };

  const setCurrentPastor = async (id) => {
    const ok = await confirm({
      title: "Set Current Pastor",
      message: "Are you sure you want to set this pastor as the current pastor?",
      confirmText: "Set Current",
      cancelText: "Cancel",
      isDanger: false,
    });
    if (!ok) return;

    try {
      await API.put(`/pastors/current/${id}`);
      toast.success("Current pastor updated");
      fetchPastors();
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Unable to update current pastor");
    }
  };

  const clearSelectedImage = () => {
    if (preview?.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }
    setFile(null);
    setPreview(null);
    setUploadStats(null);
    setUploadMeta(null);
    setExistingImage(null);
    setUploadStage("idle");
  };

  const handleExport = async () => {
    try {
      toast.info("Preparing Excel export...");
      const response = await API.get("/pastors/export", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Pastors_${new Date().toISOString().split("T")[0]}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Export successful!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to export Excel");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 bg-[#F8F6F4] min-h-screen w-full font-sans">
      <div className="max-w-[1200px] mx-auto">
        
        {/* HEADER SECTION */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#531B24] flex items-center gap-2 tracking-tight">
              Pastors Management
            </h1>
            <p className="text-sm text-slate-500 mt-1">Manage and update pastor profiles and assignments.</p>
          </div>
          <div className="relative w-full sm:w-72 md:w-80">
            <input
              className="w-full pl-4 pr-4 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-white shadow-sm"
              placeholder="Search pastor, role, or year..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* TABS NAVIGATION */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl shadow-sm border border-slate-200 w-max">
            <button
              onClick={() => setView("add")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                view === "add" 
                  ? "bg-[#531B24] text-white shadow-md" 
                  : "text-slate-600 hover:bg-slate-50 hover:text-[#531B24]"
              }`}
            >
              {editId ? <FaEdit size={12} /> : <FaPlus size={12} />} {editId ? "Edit Pastor" : "Add Pastor"}
            </button>
            <button
              onClick={() => setView("list")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                view === "list" 
                  ? "bg-[#531B24] text-white shadow-md" 
                  : "text-slate-600 hover:bg-slate-50 hover:text-[#531B24]"
              }`}
            >
              <FaUsers size={12} /> Pastor's List
            </button>
          </div>

          {view === "list" && (
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-sm w-max ml-auto sm:ml-0"
            >
              <FaFileExcel className="text-emerald-600" size={14} /> Download Excel
            </button>
          )}
        </div>

      <div
        className={`overflow-hidden transition-all duration-500 ${view === "add"
            ? "max-h-[5000px] opacity-100 mb-4"
            : "max-h-0 opacity-0 mb-0"
          }`}
      >
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
            <h2 className="text-lg font-bold text-slate-800">
              {editId ? "Edit Pastor Profile" : "Add New Pastor"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Fill in the details for the pastor's profile.</p>
          </div>

          <div className="p-5 space-y-6">
            {/* BASIC INFO - 2 Column */}
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Basic Information</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Name</label>
                  <input
                    name="name"
                    placeholder="Pastor Name"
                    value={form.name}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Email</label>
                  <input
                    name="email"
                    placeholder="Email Address"
                    value={form.email}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Phone</label>
                  <input
                    name="phone"
                    placeholder="Phone Number"
                    value={form.phone}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                  />
                </div>
              </div>
            </div>

            {/* SERVICE PERIODS */}
            <div>
              <div className="flex items-center justify-between mb-3">
                 <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Service Periods</h3>
                 <button
                    type="button"
                    onClick={() => setServicePeriods([...servicePeriods, { role: "Pastor", joinedYear: "", endYear: "" }])}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#531B24] bg-[#531B24]/10 rounded hover:bg-[#531B24]/20 transition-colors w-max"
                  >
                    <FaPlus size={10} /> Add Service Period
                  </button>
              </div>
              <div className="space-y-4">
                {servicePeriods.map((sp, idx) => (
                  <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-lg relative">
                    {servicePeriods.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setServicePeriods(servicePeriods.filter((_, i) => i !== idx))}
                        className="absolute top-2 right-2 p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <FaTimes size={12} />
                      </button>
                    )}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Role</label>
                        <select
                          value={sp.role}
                          onChange={(e) => {
                            const updated = [...servicePeriods];
                            updated[idx].role = e.target.value;
                            setServicePeriods(updated);
                          }}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-white appearance-none"
                        >
                          <option>Pastor</option>
                          <option>Senior Pastor</option>
                          <option>Associate Pastor</option>
                          <option>Youth Pastor</option>
                          <option>Worship Pastor</option>
                          <option>Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">Joined Year</label>
                        <div className="relative">
                          <FaCalendarAlt className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none" />
                          <input
                            placeholder="e.g. 2018"
                            value={sp.joinedYear}
                            onChange={(e) => {
                              const updated = [...servicePeriods];
                              updated[idx].joinedYear = e.target.value;
                              setServicePeriods(updated);
                            }}
                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-white"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide">End Year</label>
                        <div className="relative">
                          <FaCalendarAlt className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none" />
                          <input
                            placeholder="Leave empty if current"
                            value={sp.endYear}
                            onChange={(e) => {
                              const updated = [...servicePeriods];
                              updated[idx].endYear = e.target.value;
                              setServicePeriods(updated);
                            }}
                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* EDUCATION */}
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Education & Bio</h3>
              
              <div className="space-y-3 mb-4">
                {educations.map((edu, index) => (
                  <div key={index} className="flex gap-2">
                    <select
                      value={edu}
                      onChange={(e) => {
                        const updated = [...educations];
                        updated[index] = e.target.value;
                        setEducations(updated);
                      }}
                      className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50 appearance-none"
                    >
                      <option value="">Select Degree</option>
                      {educationOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>

                    {educations.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEducations(educations.filter((_, i) => i !== index))}
                        className="px-3 py-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-transparent"
                      >
                        <FaTimes size={14} />
                      </button>
                    )}
                  </div>
                ))}

                {educations.includes("Other") && (
                  <input
                    type="text"
                    placeholder="Enter custom degree"
                    value={customEducation}
                    onChange={(e) => setCustomEducation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50"
                  />
                )}

                <button
                  type="button"
                  onClick={() => setEducations([...educations, ""])}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#531B24] bg-[#531B24]/10 rounded hover:bg-[#531B24]/20 transition-colors w-max"
                >
                  <FaPlus size={10} /> Add Additional Education
                </button>
              </div>

              <textarea
                name="bio"
                placeholder="Write a short biography..."
                value={form.bio}
                onChange={handleChange}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#531B24] focus:ring-1 focus:ring-[#531B24] transition-all bg-slate-50 min-h-[100px] resize-y"
              />
            </div>

            {/* IMAGE UPLOAD (Gallery Style) */}
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Profile Image</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Dropzone */}
                {/* Native Upload Area */}
                <label
                  htmlFor="pastor-image-upload"
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 relative ${
                    isDragActive 
                      ? "border-[#531B24] bg-[#531B24]/5 scale-[1.01]" 
                      : "border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-slate-400"
                  }`}
                >
                  <FaCloudUploadAlt className={`text-3xl mb-2 transition-transform duration-300 ${isDragActive ? "text-[#531B24] scale-110" : "text-slate-400"}`} />
                  <p className="text-sm font-bold text-slate-700 mb-1">
                    Upload Pastor Image
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest text-center">
                    JPG • PNG • WEBP
                  </p>
                </label>
                <input
                  id="pastor-image-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleFileInput}
                  className="hidden"
                />

                {/* Preview & Stats */}
                <div className="flex flex-col gap-3">
                  {preview ? (
                    <div className="relative flex items-center gap-4 p-3 bg-white border border-slate-200 rounded-lg shadow-sm">
                      <div 
                        className="w-16 h-16 shrink-0 rounded-md overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer hover:ring-2 hover:ring-[#531B24] transition-all"
                        onClick={() => setShowImagePreview(true)}
                      >
                        <img src={preview} alt="Preview" className="w-full h-full object-cover" />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <div className="flex justify-between items-start mb-1">
                          <p className="text-xs font-bold text-slate-800 truncate pr-4">{uploadMeta?.name || "Pastor Image"}</p>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); clearSelectedImage(); }}
                            className="text-slate-400 hover:text-red-500 transition-colors"
                          >
                            <FaTimes size={12} />
                          </button>
                        </div>

                        {uploadStage === "processing" ? (
                          <>
                            <div className="flex justify-between items-end mb-1">
                              <p className="text-[10px] font-bold text-[#531B24] flex items-center gap-1">
                                <FaSpinner className="animate-spin" /> Compressing...
                              </p>
                              <span className="text-[10px] font-bold text-[#531B24]">{uploadProgress}%</span>
                            </div>
                            <div className="h-1 w-full bg-[#531B24]/10 rounded-full overflow-hidden">
                              <div className="h-full bg-[#531B24] transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                            </div>
                          </>
                        ) : uploadStage === "done" && uploadStats ? (
                          <div className="text-[10px] flex items-center gap-1 font-semibold text-emerald-600">
                            <FaCheckCircle /> Compressed to {(uploadStats.compressedSize / 1024 / 1024).toFixed(1)} MB (Saved {uploadStats.savingsPercentage}%)
                          </div>
                        ) : uploadMeta ? (
                          <div className="text-[10px] flex items-center gap-1 font-semibold text-[#531B24]">
                            Will compress to ~{(uploadMeta.estimatedCompressedSize / 1024 / 1024).toFixed(1)} MB
                          </div>
                        ) : (
                          <div className="text-[10px] flex items-center gap-1 font-semibold text-slate-500">
                            Image Ready
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center p-6 bg-white border border-slate-200 rounded-lg text-slate-400">
                      <div className="flex flex-col items-center gap-2">
                        <FaCamera size={24} />
                        <span className="text-xs">No image selected</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/50 flex justify-end">
            <button
              type="submit"
              disabled={loading || uploadStage === "processing"}
              className="px-6 py-2.5 text-sm font-bold text-white bg-[#531B24] rounded-lg hover:bg-[#40151c] transition-colors shadow-sm disabled:opacity-70 flex items-center gap-2"
            >
              {loading ? <FaSpinner className="animate-spin" /> : null}
              {editId ? "Update Pastor" : "Add Pastor"}
            </button>
          </div>
        </form>
      </div>

      {view === "list" && (
        loading ? (
          <p className="text-center text-slate-500">Loading...</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 px-2 sm:px-0">
            {filteredPastors.map((p, index) => (
              <div
                key={p?._id}
                className={`animate-admin-card-in bg-white rounded-xl shadow-sm border ${p?.isCurrent ? "border-emerald-500 shadow-emerald-500/10" : "border-slate-200"} transition-all duration-300 hover:-translate-y-1 hover:shadow-md flex flex-col overflow-hidden`}
                style={{
                  animationDelay: `${Math.min(index, 10) * 50}ms`,
                }}
              >
                <div className="relative h-32 sm:h-48 w-full bg-slate-100 shrink-0">
                  <img
                    src={p?.image?.url || getFallbackAvatar()}
                    alt={p?.name}
                    onError={(e) => handleImageError(e)}
                    className="h-full w-full object-cover"
                  />

                  {p?.isCurrent && (
                    <span className="absolute left-1.5 top-1.5 sm:left-3 sm:top-3 inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-emerald-500/90 backdrop-blur-sm px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[8px] sm:text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                      <FaStar className="size-2 sm:w-[10px] sm:h-[10px]" />
                      <span className="hidden sm:inline">Current</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col flex-1 p-3 sm:p-4">
                  <div className="mb-2 sm:mb-3">
                    <h2 className="text-xs sm:text-base leading-tight font-bold text-slate-800 line-clamp-1">{p?.name}</h2>
                    <p className="text-[10px] sm:text-xs font-semibold text-[#531B24] line-clamp-1">{p?.role}</p>
                  </div>

                  <div className="space-y-1 sm:space-y-1.5 mb-3 sm:mb-4 flex-1">
                    <p className="text-[10px] sm:text-[11px] text-slate-500 flex items-center gap-1.5 sm:gap-2">
                      <FaCalendarAlt className="text-slate-400 shrink-0 size-3" />
                      <span className="truncate">{p?.joinedYear} - {p?.leftYear ?? p?.endYear ?? "Present"}</span>
                    </p>
                    <p className="text-[11px] sm:text-[11px] text-slate-500 line-clamp-2">
                      {p?.bio || "No biography available"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2.5 sm:pt-3 border-t border-slate-100">
                    <button
                      onClick={() => setSelectedPastor(p)}
                      className="flex-1 flex justify-center py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded transition-colors"
                      title="View"
                    >
                      <FaEye className="size-3 sm:w-[12px] sm:h-[12px]" />
                    </button>
                    <button
                      onClick={() => handleEdit(p)}
                      className="flex-1 flex justify-center py-1.5 bg-slate-50 hover:bg-slate-100 text-amber-600 border border-slate-200 rounded transition-colors"
                      title="Edit"
                    >
                      <FaEdit className="size-3 sm:w-[12px] sm:h-[12px]" />
                    </button>
                    <button
                      onClick={() => handleDelete(p._id)}
                      className="flex-1 flex justify-center py-1.5 bg-slate-50 hover:bg-red-50 text-red-600 border border-slate-200 rounded transition-colors"
                      title="Delete"
                    >
                      <FaTrashAlt className="size-3 sm:w-[12px] sm:h-[12px]" />
                    </button>
                  </div>

                  {!p?.isCurrent && (
                    <button
                      onClick={() => setCurrentPastor(p._id)}
                      className="w-full mt-1.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[10px] sm:text-[11px] font-bold transition-colors flex items-center justify-center gap-1"
                    >
                      <FaStar size={10} />
                      Set as Current
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}
      {selectedPastor && (
        <div className="admin-modal-backdrop flex items-center justify-center bg-black/60 p-4">
          <div className="admin-card max-h-[90vh] w-full max-w-3xl overflow-y-auto">
            <div className="relative">
              <img
                src={selectedPastor?.image?.url || getFallbackAvatar()}
                alt={selectedPastor?.name}
                onError={(e) => handleImageError(e)}
                className="pastor-placeholder h-72 w-full object-cover sm:h-80"
              />

              <button
                onClick={() => setSelectedPastor(null)}
                className="admin-btn-icon absolute right-4 top-4 bg-white/90 text-slate-700 hover:bg-white"
                aria-label="Close pastor details"
              >
                ×
              </button>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-3xl font-bold text-slate-900">
                    {selectedPastor?.name}
                  </h2>
                  <p className="text-lg text-slate-600">{selectedPastor?.role}</p>
                </div>

                {selectedPastor?.isCurrent && (
                  <span className="inline-flex items-center gap-2 self-start rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
                    <FaStar />
                    Current Pastor
                  </span>
                )}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Church
                  </p>
                  <p className="mt-1 text-slate-800">{selectedPastor?.church || "-"}</p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Years Served
                  </p>
                  <p className="mt-1 text-slate-800">
                    {selectedPastor?.joinedYear} -{" "}
                    {selectedPastor?.leftYear ?? selectedPastor?.endYear ?? "Present"}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Email
                  </p>
                  <p className="mt-1 text-slate-800">{selectedPastor?.email || "-"}</p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Phone
                  </p>
                  <p className="mt-1 text-slate-800">{selectedPastor?.number || "-"}</p>
                </div>
              </div>

              <div className="mt-6 rounded-2xl bg-slate-50 p-4">
                <h3 className="mb-2 font-semibold text-slate-900">Education</h3>

                {Array.isArray(selectedPastor?.education) ? (
                  <ul className="list-disc space-y-1 pl-5 text-slate-700">
                    {selectedPastor.education.map((edu, i) => (
                      <li key={i}>{edu}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700">{selectedPastor?.education || "-"}</p>
                )}
              </div>

              <div className="mt-6 rounded-2xl bg-slate-50 p-4">
                <h3 className="mb-2 font-semibold text-slate-900">Biography</h3>
                <p className="whitespace-pre-wrap text-slate-700">
                  {selectedPastor?.bio || "No biography available"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL PREVIEW / CROP MODAL */}
      {showImagePreview && preview && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-black/95">
          <div className="flex items-center justify-between p-4 bg-black/50 absolute top-0 left-0 right-0 z-10">
            <h3 className="text-white font-bold">{isCropping ? "Crop Image" : "Image Preview"}</h3>
            <button
              type="button"
              onClick={() => {
                setShowImagePreview(false);
                setIsCropping(false);
              }}
              className="text-white/70 hover:text-white p-2"
            >
              <FaTimes size={24} />
            </button>
          </div>
          
          <div className="flex-1 relative flex items-center justify-center overflow-hidden">
            {isCropping ? (
              <div className="absolute inset-0 top-16 bottom-20">
                <Cropper
                  image={preview}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  onCropChange={setCrop}
                  onCropComplete={(_, croppedPixels) => setCroppedAreaPixels(croppedPixels)}
                  onZoomChange={setZoom}
                  classes={{ containerClassName: 'h-full w-full' }}
                />
              </div>
            ) : (
              <img src={preview} alt="Full Preview" className="max-w-full max-h-[80vh] object-contain p-4" />
            )}
          </div>

          <div className="p-4 sm:p-6 bg-black/50 flex items-center justify-center gap-4 absolute bottom-0 left-0 right-0 z-10">
            {isCropping ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsCropping(false)}
                  className="px-6 py-2.5 rounded-lg font-bold text-white bg-slate-700 hover:bg-slate-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setLoading(true);
                      const croppedFile = await getCroppedImgFile(preview, croppedAreaPixels, "cropped-pastor.jpg");
                      setFile(croppedFile);
                      setUploadStats(null);
                      setPreview(URL.createObjectURL(croppedFile));
                      setUploadMeta(prev => ({ ...prev, name: "cropped-pastor.jpg", originalSize: croppedFile.size }));
                      setIsCropping(false);
                      toast.success("Image cropped successfully. Save form to apply changes.");
                    } catch (e) {
                      console.error(e);
                      toast.error("Failed to crop image.");
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="px-6 py-2.5 rounded-lg font-bold text-white bg-[#531B24] hover:bg-[#40151c] transition-colors shadow-lg"
                >
                  Confirm
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsCropping(true)}
                className="px-6 py-2.5 rounded-lg font-bold text-[#531B24] bg-white hover:bg-slate-100 transition-colors shadow-lg"
              >
                Crop Image
              </button>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
