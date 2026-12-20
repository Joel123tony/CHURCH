import {
  buildBibleVersionToken,
  checkStorageQuota,
  deleteOfflineSongsByIds,
  getBibleTranslationMeta,
  getSongSyncIndex,
  saveBibleTranslationSafely,
  setSyncMeta,
  upsertOfflineSongs,
} from "./offlineDb";

const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

const BIBLE_TRANSLATIONS = [
  { id: "ta", name: "Tamil Bible", url: "/data/bible-ta.json", approxBytes: 13 * 1024 * 1024 },
  { id: "en", name: "English Bible", url: "/data/bible-en.json", approxBytes: 5 * 1024 * 1024 },
];

const SONG_BATCH_SIZE = 20;

let activeRunPromise = null;
let activeAbortController = null;
let listenersInitialized = false;

const yieldThread = () => new Promise((resolve) => setTimeout(resolve, 0));

const isAbortError = (err) =>
  err?.name === "AbortError" ||
  err?.code === "ERR_CANCELED" ||
  err?.message?.toLowerCase().includes("aborted");

const isQuotaError = (err) =>
  err?.name === "QuotaExceededError" ||
  err?.code === 22 ||
  err?.code === 1014 ||
  err?.message?.toLowerCase().includes("quota");

async function fetchWithSignal(url, options = {}, timeoutMs = 30000) {
  const externalSignal = options.signal;
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/**
 * Priority 1: Synchronize all supported Bible translations sequentially.
 * Returns true ONLY if all translations are verified complete in IndexedDB.
 */
async function syncBiblePriority(signal) {
  for (const translation of BIBLE_TRANSLATIONS) {
    if (signal.aborted || !navigator.onLine) return false;

    try {
      const existingMeta = await getBibleTranslationMeta(translation.id);

      let headRes;
      try {
        headRes = await fetchWithSignal(
          translation.url,
          { method: "HEAD", cache: "no-store", signal },
          10000
        );
      } catch (err) {
        if (isAbortError(err)) return false;
        // If HEAD fails offline or on network error, preserve existing offline copy if complete
        if (existingMeta?.complete) continue;
        return false;
      }

      if (!headRes.ok) {
        if (existingMeta?.complete) continue;
        return false;
      }

      const remoteVersion = buildBibleVersionToken(headRes.headers);
      const isAlreadySynced =
        Boolean(existingMeta?.complete) &&
        (remoteVersion ? existingMeta.version === remoteVersion : true);

      if (isAlreadySynced) {
        continue;
      }

      // Check available storage before downloading large Bible JSON
      const quotaCheck = await checkStorageQuota(Math.ceil(translation.approxBytes * 0.35));
      if (!quotaCheck.ok) {
        // Never delete existing complete offline data on quota limits
        return Boolean(existingMeta?.complete);
      }

      const dataRes = await fetchWithSignal(
        translation.url,
        { method: "GET", cache: "no-store", signal },
        45000
      );
      if (!dataRes.ok) {
        return false;
      }

      const getVersion = remoteVersion || buildBibleVersionToken(dataRes.headers) || `ts-${Date.now()}`;
      const bibleJson = await dataRes.json();

      if (signal.aborted || !navigator.onLine) return false;

      await saveBibleTranslationSafely({
        translationId: translation.id,
        name: translation.name,
        version: getVersion,
        etag: dataRes.headers.get("etag") || headRes.headers.get("etag") || "",
        lastModified:
          dataRes.headers.get("last-modified") || headRes.headers.get("last-modified") || "",
        contentLength: parseInt(
          dataRes.headers.get("content-length") || headRes.headers.get("content-length") || "0",
          10
        ) || 0,
        bibleJson,
        signal,
      });

      window.dispatchEvent(
        new CustomEvent("mtc-offline-bible-updated", {
          detail: { translationId: translation.id, version: getVersion },
        })
      );
    } catch (err) {
      if (isAbortError(err) || isQuotaError(err)) {
        return false;
      }
      return false;
    }

    await yieldThread();
  }

  return true;
}

async function fetchSongBatch(ids, signal) {
  // Prefer dedicated batch endpoint
  const batchRes = await fetchWithSignal(
    `${API_BASE}/song-lyrics/offline-batch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
      signal,
    },
    25000
  );

  if (batchRes.ok) {
    const json = await batchRes.json();
    return Array.isArray(json?.data) ? json.data : [];
  }

  // Fallback for older backend deployments without /offline-batch
  if (batchRes.status === 404 || batchRes.status === 405) {
    const results = [];
    const CONCURRENCY = 4;
    for (let i = 0; i < ids.length; i += CONCURRENCY) {
      if (signal.aborted || !navigator.onLine) {
        throw new DOMException("Sync aborted", "AbortError");
      }
      const slice = ids.slice(i, i + CONCURRENCY);
      const fetched = await Promise.all(
        slice.map(async (id) => {
          const r = await fetchWithSignal(`${API_BASE}/song-lyrics/${id}`, { signal }, 20000);
          if (!r.ok) throw new Error(`Failed to fetch song ${id}`);
          const payload = await r.json();
          return payload?.data || null;
        })
      );
      results.push(...fetched.filter(Boolean));
    }
    return results;
  }

  throw new Error(`Batch sync failed with HTTP ${batchRes.status}`);
}

/**
 * Priority 2: Synchronize song lyrics only after Bible synchronization succeeds.
 * Downloads only missing or updated songs in small batches and resumes cleanly if interrupted.
 */
async function syncSongLyricsPriority(signal) {
  if (signal.aborted || !navigator.onLine) return false;

  try {
    const listRes = await fetchWithSignal(
      `${API_BASE}/song-lyrics?sort=newest`,
      { method: "GET", cache: "no-store", signal },
      35000
    );

    if (!listRes.ok) return false;
    const listPayload = await listRes.json();
    const serverSongs = Array.isArray(listPayload?.data) ? listPayload.data : [];

    const localIndex = await getSongSyncIndex();
    const serverIdSet = new Set(serverSongs.map((s) => s._id));

    const deletedIds = [];
    for (const localId of localIndex.keys()) {
      if (!serverIdSet.has(localId)) {
        deletedIds.push(localId);
      }
    }

    const toFetchIds = [];
    for (const serverSong of serverSongs) {
      const local = localIndex.get(serverSong._id);
      if (
        !local ||
        !local.hasFullLyrics ||
        String(local.updatedAt || "") !== String(serverSong.updatedAt || "")
      ) {
        toFetchIds.push(serverSong._id);
      }
    }

    if (toFetchIds.length === 0 && deletedIds.length === 0) {
      return true;
    }

    if (toFetchIds.length > 0) {
      const quotaCheck = await checkStorageQuota(1024 * 1024);
      if (!quotaCheck.ok) return false;
    }

    let updatedCount = 0;
    for (let i = 0; i < toFetchIds.length; i += SONG_BATCH_SIZE) {
      if (signal.aborted || !navigator.onLine) {
        return false;
      }

      const batchIds = toFetchIds.slice(i, i + SONG_BATCH_SIZE);
      const batchSongs = await fetchSongBatch(batchIds, signal);

      if (signal.aborted || !navigator.onLine) {
        return false;
      }

      await upsertOfflineSongs(batchSongs);
      updatedCount += batchSongs.length;
      await yieldThread();
    }

    if (deletedIds.length > 0) {
      await deleteOfflineSongsByIds(deletedIds);
    }

    await setSyncMeta("songs:sync", {
      complete: true,
      totalCount: serverSongs.length,
      lastSyncAt: new Date().toISOString(),
    });

    if (updatedCount > 0 || deletedIds.length > 0) {
      window.dispatchEvent(
        new CustomEvent("mtc-offline-songs-updated", {
          detail: { updatedCount, deletedCount: deletedIds.length },
        })
      );
    }

    return true;
  } catch (err) {
    if (isAbortError(err) || isQuotaError(err)) {
      return false;
    }
    return false;
  }
}

export async function runOfflineSync() {
  if (typeof window === "undefined" || !navigator.onLine) return false;
  if (activeRunPromise) return activeRunPromise;

  activeAbortController = new AbortController();
  const { signal } = activeAbortController;

  activeRunPromise = (async () => {
    try {
      // Priority 1: Complete Bible (Tamil + English)
      const bibleComplete = await syncBiblePriority(signal);
      if (!bibleComplete || signal.aborted || !navigator.onLine) {
        return false;
      }

      // Priority 2: Song Lyrics (only starts after Bible synchronization finishes)
      return await syncSongLyricsPriority(signal);
    } catch {
      return false;
    } finally {
      activeRunPromise = null;
      activeAbortController = null;
    }
  })();

  return activeRunPromise;
}

export function initOfflineSync() {
  if (typeof window === "undefined" || listenersInitialized) return;
  listenersInitialized = true;

  const scheduleSync = () => {
    if (!navigator.onLine) return;
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => {
        runOfflineSync().catch(() => {});
      }, { timeout: 2500 });
    } else {
      setTimeout(() => {
        runOfflineSync().catch(() => {});
      }, 1200);
    }
  };

  window.addEventListener("online", () => {
    runOfflineSync().catch(() => {});
  });

  window.addEventListener("offline", () => {
    activeAbortController?.abort();
  });

  if (document.readyState === "complete") {
    scheduleSync();
  } else {
    window.addEventListener("load", scheduleSync, { once: true });
  }
}
