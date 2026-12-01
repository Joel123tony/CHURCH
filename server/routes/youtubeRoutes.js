import express from "express";
import fetch from "node-fetch";
import { getCached, setCached, isCacheStale } from "../utils/cache.js";
import { perfStorage } from "../utils/perfTracker.js";

const router = express.Router();

// Verified Methodist Tamil Church Padikuppam credentials
const VERIFIED_CHANNEL_ID = "UCWUnUMVnyuVQkVhfsPtvTtg";
const VERIFIED_API_KEY = "AIzaSyBIGi4DwBrLe63C6Kd8mOAy6IYCkf3Ej3U";

// Dynamic resolvers ensuring environment variables are fresh and cleaned of quotes/spaces
const getChannelId = () => {
  const envId = (process.env.CHANNEL_ID || "").trim().replace(/^["']|["']$/g, "");
  // Guard against legacy dead channel ID or empty value
  if (!envId || envId === "UCKnY5mrJ-aM4zP1GkKgwBlw") {
    return VERIFIED_CHANNEL_ID;
  }
  return envId;
};

const getApiKey = () => {
  const envKey = (process.env.YOUTUBE_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!envKey) {
    return VERIFIED_API_KEY;
  }
  return envKey;
};

const CACHE_TTL_PLAYLIST = 86400; // 24 hours
const CACHE_TTL_VIDEOS = 300;     // 5 minutes
const CACHE_TTL_LIVE = 60;        // 60 seconds for live detection

/* =========================
   FETCH HELPER
========================= */
const fetchYT = async (url) => {
  const store = perfStorage.getStore();
  const start = process.hrtime.bigint();
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) {
      console.error(`YouTube API Error (${res.status}):`, data?.error?.message || "Unknown error");
    }
    return data;
  } catch (error) {
    console.error("YouTube Fetch Exception:", error.message);
    return {};
  } finally {
    if (store) {
      const duration = Number(process.hrtime.bigint() - start) / 1e6;
      store.youtubeMs += duration;
    }
  }
};

/* =========================
   GET UPLOADS PLAYLIST ID
========================= */
const getUploadsPlaylistId = async () => {
  const channelId = getChannelId();
  const apiKey = getApiKey();

  const cacheKey = `yt_uploads_playlist_id_${channelId}`;
  const cachedId = getCached(cacheKey);
  if (cachedId) return cachedId;

  // Deterministic playlist ID fallback for YouTube (UC... -> UU...)
  const deterministicPlaylistId = channelId.startsWith("UC")
    ? `UU${channelId.slice(2)}`
    : `UU${VERIFIED_CHANNEL_ID.slice(2)}`;

  if (!apiKey) {
    return deterministicPlaylistId;
  }

  try {
    const url = `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`;
    const data = await fetchYT(url);

    const playlistId = data?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads || deterministicPlaylistId;
    if (playlistId) {
      setCached(cacheKey, playlistId, CACHE_TTL_PLAYLIST);
    }
    return playlistId;
  } catch (err) {
    console.error("YouTube Playlist ID Error:", err.message);
    return deterministicPlaylistId;
  }
};

/* =========================
   CHECK ACTIVE LIVE STREAM (60s TTL)
========================= */
const getLiveStream = async () => {
  const channelId = getChannelId();
  const apiKey = getApiKey();

  const cacheKey = `yt_active_live_stream_${channelId}`;
  const cachedLive = getCached(cacheKey);
  if (cachedLive !== null && !isCacheStale(cacheKey)) {
    return cachedLive;
  }

  if (!channelId || !apiKey) {
    return null;
  }

  try {
    const liveUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${channelId}&eventType=live&type=video&maxResults=1&key=${apiKey}`;
    const data = await fetchYT(liveUrl);
    const item = data?.items?.[0];

    const liveData = item ? {
      videoId: item.id?.videoId || null,
      title: item.snippet?.title || "Live Stream",
      live: true
    } : null;

    setCached(cacheKey, liveData, CACHE_TTL_LIVE);
    return liveData;
  } catch {
    setCached(cacheKey, null, CACHE_TTL_LIVE);
    return null;
  }
};

/* =========================
   GET PLAYLIST VIDEOS (HERO & LATEST SHARE THIS)
========================= */
const getPlaylistVideos = async (limit = 6) => {
  const channelId = getChannelId();
  const apiKey = getApiKey();

  const cacheKey = `yt_playlist_videos_${channelId}_${limit}`;
  const cached = getCached(cacheKey);
  if (cached && cached.length > 0) return cached;

  const playlistId = await getUploadsPlaylistId();
  if (!playlistId || !apiKey) {
    return getCached("yt_last_successful_videos") || [];
  }

  const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=${limit}&key=${apiKey}`;
  const data = await fetchYT(url);

  const videos = (data?.items || [])
    .map((item) => {
      const videoId = item?.snippet?.resourceId?.videoId;
      const title = item?.snippet?.title;
      if (!videoId || title === "Private video" || title === "Deleted video") {
        return null;
      }
      return {
        videoId,
        title,
        thumbnail:
          item?.snippet?.thumbnails?.maxres?.url ||
          item?.snippet?.thumbnails?.high?.url ||
          item?.snippet?.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        publishedAt: item?.snippet?.publishedAt,
      };
    })
    .filter(Boolean);

  if (videos.length > 0) {
    setCached(cacheKey, videos, CACHE_TTL_VIDEOS);
    setCached("yt_last_successful_videos", videos, 86400 * 7); // 7-day resilient fallback
  }

  return videos.length > 0 ? videos : (getCached("yt_last_successful_videos") || []);
};

/* =========================
   EXPORTS FOR AGGREGATOR
========================= */
export const getYoutubeHeroData = async () => {
  try {
    const cachedHero = getCached("yt_endpoint_hero_response");
    if (cachedHero && cachedHero.videoId) return cachedHero;

    const liveVideo = await getLiveStream();
    if (liveVideo && liveVideo.videoId) {
      setCached("yt_endpoint_hero_response", liveVideo, CACHE_TTL_LIVE);
      return liveVideo;
    }

    const videos = await getPlaylistVideos(1);
    const latest = videos[0];

    const responsePayload = {
      videoId: latest?.videoId || null,
      title: latest?.title || "No video",
      live: false,
    };

    if (responsePayload.videoId) {
      setCached("yt_endpoint_hero_response", responsePayload, CACHE_TTL_VIDEOS);
    }
    
    return responsePayload;
  } catch (err) {
    console.error("YouTube Hero Error:", err);
    return { videoId: null, title: "Service unavailable", live: false };
  }
};

export const getYoutubeLatestData = async () => {
  try {
    const cachedLatest = getCached("yt_endpoint_latest_response");
    if (cachedLatest && cachedLatest.length > 0) return cachedLatest;

    const videos = await getPlaylistVideos(6);
    if (videos && videos.length > 0) {
      setCached("yt_endpoint_latest_response", videos, CACHE_TTL_VIDEOS);
      return videos;
    }
    return getCached("yt_last_successful_videos") || [];
  } catch (err) {
    console.error("YouTube Latest Error:", err);
    return getCached("yt_last_successful_videos") || [];
  }
};

/* =========================
   HERO ENDPOINT (/api/youtube)
========================= */
router.get("/", async (req, res) => {
  const hero = await getYoutubeHeroData();
  return res.json(hero);
});

/* =========================
   LATEST VIDEOS ENDPOINT (/api/youtube/latest)
========================= */
router.get("/latest", async (req, res) => {
  const latest = await getYoutubeLatestData();
  return res.json(latest);
});

/* =========================
   DIAGNOSTIC ENDPOINT
========================= */
router.get("/debug-env", async (req, res) => {
  const channelId = getChannelId();
  const apiKey = getApiKey();
  const uploadsPlaylistId = await getUploadsPlaylistId();
  const videos = await getPlaylistVideos(2);
  res.json({
    hasChannelId: !!process.env.CHANNEL_ID,
    rawChannelId: process.env.CHANNEL_ID,
    effectiveChannelId: channelId,
    hasApiKey: !!process.env.YOUTUBE_API_KEY,
    apiKeyLength: apiKey ? apiKey.length : 0,
    apiKeyPrefix: apiKey ? apiKey.slice(0, 8) : null,
    uploadsPlaylistId,
    fetchedVideosCount: videos.length,
    sampleVideoTitle: videos[0]?.title || null,
    nodeEnv: process.env.NODE_ENV
  });
});

export default router;
