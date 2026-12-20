import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import API from "../api/axios";
import { Search, Music, X, ArrowLeft } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import { searchOfflineSongs } from "../services/offlineDb";

export default function SongLyrics() {
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [serviceSongsOnly, setServiceSongsOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 15;
  const fullSongsCacheRef = useRef([]);
  const fetchSeqRef = useRef(0);

  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [requestSongName, setRequestSongName] = useState("");
  const [requestDetails, setRequestDetails] = useState("");
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  const searchInputRef = useRef(null);
  const listContainerRef = useRef(null);
  const { t } = useLanguage();

  useEffect(() => {
    setCurrentPage(1);
    fetchSongs();
  }, [searchQuery, serviceSongsOnly]);

  useEffect(() => {
    const handleSongsUpdated = () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        searchOfflineSongs(searchQuery, "alphabetical", { serviceOnly: serviceSongsOnly }).then(setSongs).catch(() => { });
      }
    };
    window.addEventListener("mtc-offline-songs-updated", handleSongsUpdated);
    return () => window.removeEventListener("mtc-offline-songs-updated", handleSongsUpdated);
  }, [searchQuery, serviceSongsOnly]);

  const fetchSongs = async () => {
    const currentSeq = ++fetchSeqRef.current;

    // Immediate instant restore when toggling OFF with empty search and cached full list
    if (!serviceSongsOnly && !searchQuery.trim() && fullSongsCacheRef.current.length > 0) {
      setSongs(fullSongsCacheRef.current);
      setLoading(false);
      return;
    }

    // Show already-cached filtered service songs immediately while refreshing in background
    if (serviceSongsOnly && fullSongsCacheRef.current.length > 0) {
      const q = searchQuery.trim().toLowerCase();
      const instantFiltered = fullSongsCacheRef.current.filter((song) => {
        if (!song.isServiceSong) return false;
        if (!q) return true;
        return [song.title, song.normalizedTitle, song.titleTamil, song.titleEnglish].some(
          (f) => typeof f === "string" && f.toLowerCase().includes(q)
        );
      });
      setSongs(instantFiltered);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const offlineSongs = await searchOfflineSongs(searchQuery, "alphabetical", { serviceOnly: serviceSongsOnly });
        if (currentSeq === fetchSeqRef.current) setSongs(offlineSongs);
        return;
      }
      const params = new URLSearchParams({
        search: searchQuery,
        sort: "alphabetical",
      });
      if (serviceSongsOnly) {
        params.set("serviceOnly", "true");
      }
      const res = await API.get(`/song-lyrics?${params.toString()}`);
      if (currentSeq !== fetchSeqRef.current) return;

      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      if (!serviceSongsOnly && !searchQuery.trim()) {
        fullSongsCacheRef.current = list;
      } else if (serviceSongsOnly && !searchQuery.trim() && fullSongsCacheRef.current.length > 0) {
        const serviceIds = new Set(list.map((item) => item._id));
        fullSongsCacheRef.current = fullSongsCacheRef.current.map((item) => ({
          ...item,
          isServiceSong: serviceIds.has(item._id),
        }));
      }
      setSongs(list);
    } catch (err) {
      const offlineSongs = await searchOfflineSongs(searchQuery, "alphabetical", { serviceOnly: serviceSongsOnly });
      if (currentSeq === fetchSeqRef.current) setSongs(offlineSongs);
    } finally {
      if (currentSeq === fetchSeqRef.current) setLoading(false);
    }
  };

  const handleOpenRequestModal = () => {
    setRequestSongName(searchQuery);
    setRequestDetails("");
    setIsRequestModalOpen(true);
  };

  const handleSubmitRequest = async () => {
    if (!requestSongName.trim()) {
      toast.error(t("Please enter the song name."));
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error(t("Unable to send the request. Please try again."));
      return;
    }

    setIsSubmittingRequest(true);
    try {
      await API.post("/song-requests", {
        songName: requestSongName.trim(),
        details: requestDetails.trim()
      });
      toast.success(t("Song request sent successfully!"));
      setIsRequestModalOpen(false);
    } catch (err) {
      if (err.response?.status === 409) {
        toast.error(t("This song has already been requested."));
      } else {
        toast.error(t("Unable to send the request. Please try again."));
      }
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    if (listContainerRef.current) {
      const yOffset = -100;
      const y = listContainerRef.current.getBoundingClientRect().top + window.scrollY + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  const totalPages = Math.ceil(songs.length / ITEMS_PER_PAGE);
  const currentSongs = songs.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  return (
    <div className="min-h-screen bg-[#F4EFE7] pb-20">

      {/* =========================
          STICKY SECONDARY NAV 
      ========================= */}
      <div className="sticky top-20 z-40 bg-[#F4EFE7] border-b border-[#d4af37]/20 shadow-sm pt-4 pb-4">
        <div className="container-custom mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mx-auto flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#531B24] truncate">{t("Song Lyrics")}</h1>

              <button
                type="button"
                aria-pressed={serviceSongsOnly}
                onClick={() => setServiceSongsOnly((prev) => !prev)}
                className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#5d1324] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors shadow-sm ${serviceSongsOnly
                  ? "bg-[#5d1324] text-white hover:bg-[#490f1c]"
                  : "bg-white text-[#5d1324] hover:bg-[#5d1324]/5"
                  }`}
              >
                {serviceSongsOnly ? (
                  <>
                    <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                    <span>Back</span>
                  </>
                ) : (
                  <span>Service Songs</span>
                )}
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative shadow-sm rounded-xl bg-white flex items-center p-1 sm:p-1.5 border border-[#d4af37]/30 w-full">
              <Search className="h-5 w-5 text-slate-400 ml-2.5 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder={t("Search songs...")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent px-3 py-2 text-base focus:outline-none text-slate-800"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="p-1.5 text-slate-400 hover:text-slate-600 transition-colors rounded-full mr-1 shrink-0"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="container-custom mx-auto px-4 sm:px-6">

        <div ref={listContainerRef} className="max-w-3xl mx-auto mt-10">


          {/* Song List */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#531B24]/20 border-t-[#531B24]" />
            </div>
          ) : songs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 bg-white rounded-3xl border border-[#d4af37]/20 shadow-sm px-6 text-center">
              <Music className="w-16 h-16 text-slate-300 mb-4" />
              <p className="text-slate-500 font-medium text-lg mb-2">{t("Song not found")}</p>

              {searchQuery && (
                <>
                  <p className="text-slate-400 text-sm mb-6 max-w-sm">
                    {t("Can't find the song you're looking for?")}
                  </p>
                  <button
                    onClick={handleOpenRequestModal}
                    className="bg-[#531B24] text-white px-6 py-2.5 rounded-xl font-bold hover:bg-[#6c232f] transition-colors shadow-sm"
                  >
                    {t("Request Song")}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col border-t border-[#531B24]/10 mt-6">
              {currentSongs.map((song) => (
                <Link
                  key={song._id}
                  to={`/song-lyrics/${song._id}`}
                  className="group block py-4 sm:py-5 border-b border-[#531B24]/10 hover:bg-[#531B24]/5 transition-colors px-3 sm:px-4 -mx-3 sm:-mx-4 rounded-xl sm:rounded-none"
                >
                  <h3 className="font-bold text-lg sm:text-xl text-[#531B24] group-hover:text-[#ee0039] transition-colors break-words">
                    {song.titleTamil || song.title}
                  </h3>
                  {song.titleEnglish && (
                    <p className="text-sm sm:text-base font-medium text-slate-600 opacity-80 mt-1 sm:mt-1.5 break-words">
                      {song.titleEnglish}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}

          {/* Pagination Controls */}
          {!loading && totalPages > 1 && (
            <div className="mt-10 mb-8 flex flex-col sm:flex-row justify-center items-center gap-4 sm:gap-6 text-sm font-semibold text-slate-600">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="flex items-center gap-1 hover:text-[#531B24] disabled:opacity-30 disabled:hover:text-slate-600 transition-colors"
                aria-label="Previous page"
              >
                <span className="text-lg leading-none">‹</span> Previous
              </button>

              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => handlePageChange(pageNum)}
                    className={`transition-all px-1 ${currentPage === pageNum
                      ? 'text-[#531B24] border-b-2 border-[#531B24] font-bold'
                      : 'hover:text-[#531B24]'
                      }`}
                  >
                    {pageNum}
                  </button>
                ))}
              </div>

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1 hover:text-[#531B24] disabled:opacity-30 disabled:hover:text-slate-600 transition-colors"
                aria-label="Next page"
              >
                Next <span className="text-lg leading-none">›</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* REQUEST MODAL */}
      {isRequestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden animate-slide-up">
            <div className="p-5">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold text-slate-800">
                  {t("Request a Song")}
                </h3>
                <button
                  onClick={() => !isSubmittingRequest && setIsRequestModalOpen(false)}
                  disabled={isSubmittingRequest}
                  className="p-1 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    {t("Song Name")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={requestSongName}
                    onChange={(e) => setRequestSongName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37] outline-none transition-all text-slate-800"
                    placeholder="Enter song name..."
                    disabled={isSubmittingRequest}
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    {t("Optional details")}
                  </label>
                  <textarea
                    value={requestDetails}
                    onChange={(e) => setRequestDetails(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37] outline-none transition-all text-slate-800 resize-none h-24"
                    placeholder={t("Artist, album, lyrics, YouTube link, or any other details...")}
                    disabled={isSubmittingRequest}
                  />
                </div>

                <button
                  onClick={handleSubmitRequest}
                  disabled={isSubmittingRequest || !requestSongName.trim()}
                  className="w-full bg-[#531B24] text-white py-3 rounded-xl font-bold tracking-wide hover:bg-[#6c232f] transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2 flex justify-center items-center h-[52px]"
                >
                  {isSubmittingRequest ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    t("Send Request")
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
