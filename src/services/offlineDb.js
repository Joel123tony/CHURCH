const DB_NAME = "mtc_offline_db";
const DB_VERSION = 1;

export const STORES = {
  SYNC_META: "sync_meta",
  BIBLE_TRANSLATIONS: "bible_translations",
  BIBLE_BOOKS: "bible_books",
  BIBLE_CHAPTERS: "bible_chapters",
  BIBLE_VERSES: "bible_verses",
  SONG_LYRICS: "song_lyrics",
};

const yieldToMainThread = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

let dbPromise = null;

export function openOfflineDb() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not supported in this environment."));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.SYNC_META)) {
        db.createObjectStore(STORES.SYNC_META, { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains(STORES.BIBLE_TRANSLATIONS)) {
        db.createObjectStore(STORES.BIBLE_TRANSLATIONS, { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains(STORES.BIBLE_BOOKS)) {
        const store = db.createObjectStore(STORES.BIBLE_BOOKS, { keyPath: "key" });
        store.createIndex("by_translation_slot", "translationSlot", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.BIBLE_CHAPTERS)) {
        const store = db.createObjectStore(STORES.BIBLE_CHAPTERS, { keyPath: "key" });
        store.createIndex("by_translation_slot", "translationSlot", { unique: false });
        store.createIndex("by_book_slot", "bookSlot", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.BIBLE_VERSES)) {
        const store = db.createObjectStore(STORES.BIBLE_VERSES, { keyPath: "key" });
        store.createIndex("by_translation_slot", "translationSlot", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.SONG_LYRICS)) {
        const store = db.createObjectStore(STORES.SONG_LYRICS, { keyPath: "_id" });
        store.createIndex("by_updatedAt", "updatedAt", { unique: false });
        store.createIndex("by_normalizedTitle", "normalizedTitle", { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Failed to open IndexedDB"));
    };
  });

  return dbPromise;
}

const requestToPromise = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const txDonePromise = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction error"));
  });

async function compressJson(value) {
  if (typeof CompressionStream === "undefined") {
    return { format: "json", payload: value };
  }
  try {
    const jsonBytes = new TextEncoder().encode(JSON.stringify(value));
    const compressedStream = new Blob([jsonBytes])
      .stream()
      .pipeThrough(new CompressionStream("gzip"));
    const buffer = await new Response(compressedStream).arrayBuffer();
    return { format: "gzip-json", payload: new Uint8Array(buffer) };
  } catch {
    return { format: "json", payload: value };
  }
}

async function decompressJson(record) {
  if (!record) return null;
  if (record.format === "gzip-json" && typeof DecompressionStream !== "undefined") {
    const stream = new Blob([record.payload])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  }
  return record.payload;
}

export async function checkStorageQuota(minRequiredBytes = 5 * 1024 * 1024) {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { ok: true, usage: null, quota: null, available: null };
  }
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const available = quota > 0 ? Math.max(0, quota - usage) : null;
    const ok = available === null ? true : available >= minRequiredBytes;
    return { ok, usage, quota, available };
  } catch {
    return { ok: true, usage: null, quota: null, available: null };
  }
}

export async function getSyncMeta(key) {
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.SYNC_META, "readonly");
  return requestToPromise(tx.objectStore(STORES.SYNC_META).get(key));
}

export async function setSyncMeta(key, value) {
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.SYNC_META, "readwrite");
  tx.objectStore(STORES.SYNC_META).put({ key, ...value });
  await txDonePromise(tx);
}

export async function deleteSyncMeta(key) {
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.SYNC_META, "readwrite");
  tx.objectStore(STORES.SYNC_META).delete(key);
  await txDonePromise(tx);
}

export async function getBibleTranslationMeta(translationId) {
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.BIBLE_TRANSLATIONS, "readonly");
  return requestToPromise(tx.objectStore(STORES.BIBLE_TRANSLATIONS).get(translationId));
}

async function deleteIndexMatches(store, indexName, keyValue) {
  const index = store.index(indexName);
  const cursorReq = index.openKeyCursor(IDBKeyRange.only(keyValue));
  await new Promise((resolve, reject) => {
    cursorReq.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        store.delete(cursor.primaryKey);
        cursor.continue();
      } else {
        resolve();
      }
    };
    cursorReq.onerror = () => reject(cursorReq.error);
  });
}

async function clearBibleSlot(translationId, slot) {
  if (!slot) return;
  const db = await openOfflineDb();
  const translationSlot = `${translationId}@${slot}`;
  const tx = db.transaction(
    [STORES.BIBLE_BOOKS, STORES.BIBLE_CHAPTERS, STORES.BIBLE_VERSES],
    "readwrite"
  );
  await Promise.all([
    deleteIndexMatches(tx.objectStore(STORES.BIBLE_BOOKS), "by_translation_slot", translationSlot),
    deleteIndexMatches(tx.objectStore(STORES.BIBLE_CHAPTERS), "by_translation_slot", translationSlot),
    deleteIndexMatches(tx.objectStore(STORES.BIBLE_VERSES), "by_translation_slot", translationSlot),
  ]);
  await txDonePromise(tx);
}

const inFlightBibleWrites = new Map();

export function buildBibleVersionToken(headers) {
  if (!headers || typeof headers.get !== "function") return "";
  const etag = headers.get("etag") || "";
  const lastModified = headers.get("last-modified") || "";
  if (etag || lastModified) {
    return `${etag}|${lastModified}`;
  }
  const contentLength = headers.get("content-length") || "";
  return contentLength ? `len:${contentLength}` : "";
}

/**
 * Safely writes a Bible translation into an inactive staging slot in micro-batches,
 * supporting resume if interrupted and atomically swapping activeSlot only once complete.
 * Existing complete offline data is never overwritten or deleted if an error occurs.
 */
export async function saveBibleTranslationSafely(params) {
  const { translationId } = params;
  if (inFlightBibleWrites.has(translationId)) {
    return inFlightBibleWrites.get(translationId);
  }
  const writePromise = performSaveBibleTranslationSafely(params).finally(() => {
    inFlightBibleWrites.delete(translationId);
  });
  inFlightBibleWrites.set(translationId, writePromise);
  return writePromise;
}

async function performSaveBibleTranslationSafely({
  translationId,
  name,
  version,
  etag = "",
  lastModified = "",
  contentLength = 0,
  bibleJson,
  signal,
}) {
  const db = await openOfflineDb();
  const currentMeta = await getBibleTranslationMeta(translationId);
  const oldSlot = currentMeta?.complete ? currentMeta.activeSlot : null;
  const targetSlot = oldSlot === "a" ? "b" : "a";
  const translationSlot = `${translationId}@${targetSlot}`;
  const stagingKey = `bible:staging:${translationId}`;

  const existingStaging = await getSyncMeta(stagingKey);
  let writtenBooksSet = new Set();

  if (existingStaging && existingStaging.slot === targetSlot && existingStaging.version === version) {
    writtenBooksSet = new Set(existingStaging.writtenBooks || []);
  } else {
    await clearBibleSlot(translationId, targetSlot);
    await setSyncMeta(stagingKey, {
      translationId,
      slot: targetSlot,
      version,
      writtenBooks: [],
      startedAt: new Date().toISOString(),
    });
  }

  const allBooks = Object.keys(bibleJson || {});
  let totalChapters = 0;
  let totalVerses = 0;
  for (const bookName of allBooks) {
    const chapters = bibleJson[bookName] || {};
    const chapKeys = Object.keys(chapters);
    totalChapters += chapKeys.length;
    for (const c of chapKeys) {
      totalVerses += Object.keys(chapters[c] || {}).length;
    }
  }

  const BOOKS_PER_BATCH = 6;
  for (let i = 0; i < allBooks.length; i += BOOKS_PER_BATCH) {
    if (signal?.aborted) {
      throw new DOMException("Sync aborted", "AbortError");
    }

    const batchBooks = allBooks.slice(i, i + BOOKS_PER_BATCH);
    const pendingBooks = batchBooks.filter((book) => !writtenBooksSet.has(book));

    if (pendingBooks.length > 0) {
      const compressedEntries = await Promise.all(
        pendingBooks.map(async (book) => ({
          book,
          order: allBooks.indexOf(book),
          chapters: bibleJson[book] || {},
          encoded: await compressJson(bibleJson[book] || {}),
        }))
      );

      if (signal?.aborted) {
        throw new DOMException("Sync aborted", "AbortError");
      }

      const tx = db.transaction(
        [STORES.BIBLE_BOOKS, STORES.BIBLE_CHAPTERS, STORES.BIBLE_VERSES, STORES.SYNC_META],
        "readwrite"
      );

      const booksStore = tx.objectStore(STORES.BIBLE_BOOKS);
      const chaptersStore = tx.objectStore(STORES.BIBLE_CHAPTERS);
      const versesStore = tx.objectStore(STORES.BIBLE_VERSES);
      const metaStore = tx.objectStore(STORES.SYNC_META);

      for (const entry of compressedEntries) {
        const bookKey = `${translationSlot}:${entry.book}`;
        const chapterNums = Object.keys(entry.chapters);

        booksStore.put({
          key: bookKey,
          translationId,
          slot: targetSlot,
          translationSlot,
          bookOrder: entry.order,
          name: entry.book,
          chaptersCount: chapterNums.length,
        });

        for (const chapNum of chapterNums) {
          chaptersStore.put({
            key: `${bookKey}:${chapNum}`,
            translationId,
            slot: targetSlot,
            translationSlot,
            book: entry.book,
            bookSlot: bookKey,
            chapter: chapNum,
            verseCount: Object.keys(entry.chapters[chapNum] || {}).length,
          });
        }

        versesStore.put({
          key: bookKey,
          translationId,
          slot: targetSlot,
          translationSlot,
          book: entry.book,
          bookOrder: entry.order,
          format: entry.encoded.format,
          payload: entry.encoded.payload,
        });

        writtenBooksSet.add(entry.book);
      }

      metaStore.put({
        key: stagingKey,
        translationId,
        slot: targetSlot,
        version,
        writtenBooks: Array.from(writtenBooksSet),
        updatedAt: new Date().toISOString(),
      });

      await txDonePromise(tx);
    }

    await yieldToMainThread();
  }

  if (signal?.aborted) {
    throw new DOMException("Sync aborted", "AbortError");
  }

  // Atomic commit: switch activeSlot and clear staging marker in one transaction
  const commitTx = db.transaction([STORES.BIBLE_TRANSLATIONS, STORES.SYNC_META], "readwrite");
  commitTx.objectStore(STORES.BIBLE_TRANSLATIONS).put({
    id: translationId,
    name,
    language: translationId,
    version,
    etag,
    lastModified,
    contentLength,
    activeSlot: targetSlot,
    complete: true,
    bookCount: allBooks.length,
    chapterCount: totalChapters,
    verseCount: totalVerses,
    updatedAt: new Date().toISOString(),
  });
  commitTx.objectStore(STORES.SYNC_META).delete(stagingKey);
  await txDonePromise(commitTx);

  // Clean up previous slot only after atomic commit succeeded
  if (oldSlot && oldSlot !== targetSlot) {
    await clearBibleSlot(translationId, oldSlot).catch(() => {});
  }
}

export async function getOfflineBibleTranslation(translationId) {
  const db = await openOfflineDb();
  const meta = await getBibleTranslationMeta(translationId);
  if (!meta?.complete || !meta?.activeSlot) return null;

  const translationSlot = `${translationId}@${meta.activeSlot}`;
  const tx = db.transaction([STORES.BIBLE_BOOKS, STORES.BIBLE_VERSES], "readonly");
  const booksReq = tx.objectStore(STORES.BIBLE_BOOKS).index("by_translation_slot").getAll(IDBKeyRange.only(translationSlot));
  const versesReq = tx.objectStore(STORES.BIBLE_VERSES).index("by_translation_slot").getAll(IDBKeyRange.only(translationSlot));

  const [books, verseRecords] = await Promise.all([
    requestToPromise(booksReq),
    requestToPromise(versesReq),
  ]);

  if (!books.length || books.length !== verseRecords.length) {
    return null;
  }

  const recordByBook = new Map(verseRecords.map((rec) => [rec.book, rec]));
  books.sort((a, b) => a.bookOrder - b.bookOrder);

  const decodedEntries = await Promise.all(
    books.map(async (b) => {
      const rec = recordByBook.get(b.name);
      if (!rec) return null;
      const chapters = await decompressJson(rec);
      return [b.name, chapters];
    })
  );

  const assembled = {};
  for (const pair of decodedEntries) {
    if (!pair || !pair[1]) return null;
    assembled[pair[0]] = pair[1];
  }
  return assembled;
}

export async function getAllOfflineBibles() {
  try {
    const [en, ta] = await Promise.all([
      getOfflineBibleTranslation("en"),
      getOfflineBibleTranslation("ta"),
    ]);
    return { en, ta };
  } catch {
    return { en: null, ta: null };
  }
}

export async function getSongSyncIndex() {
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.SONG_LYRICS, "readonly");
  const all = await requestToPromise(tx.objectStore(STORES.SONG_LYRICS).getAll());
  return new Map(
    all.map((song) => [
      song._id,
      {
        _id: song._id,
        updatedAt: song.updatedAt || "",
        hasFullLyrics: Boolean(song.hasFullLyrics),
      },
    ])
  );
}

export async function upsertOfflineSongs(songs) {
  if (!Array.isArray(songs) || songs.length === 0) return;
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.SONG_LYRICS, "readwrite");
  const store = tx.objectStore(STORES.SONG_LYRICS);
  const syncedAt = new Date().toISOString();

  for (const song of songs) {
    if (!song?._id) continue;
    store.put({
      ...song,
      normalizedTitle: (song.normalizedTitle || song.titleTamil || song.title || "").toLowerCase(),
      hasFullLyrics: true,
      syncedAt,
    });
  }

  await txDonePromise(tx);
}

export async function deleteOfflineSongsByIds(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const db = await openOfflineDb();
  const tx = db.transaction(STORES.SONG_LYRICS, "readwrite");
  const store = tx.objectStore(STORES.SONG_LYRICS);
  for (const id of ids) {
    store.delete(id);
  }
  await txDonePromise(tx);
}

export async function searchOfflineSongs(search = "", sort = "alphabetical", { serviceOnly = false } = {}) {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.SONG_LYRICS, "readonly");
    const all = await requestToPromise(tx.objectStore(STORES.SONG_LYRICS).getAll());

    const query = (search || "").trim().toLowerCase();
    let filtered = serviceOnly ? all.filter((song) => Boolean(song.isServiceSong)) : all;

    if (query) {
      filtered = filtered.filter((song) => {
        const fields = [
          song.title,
          song.normalizedTitle,
          song.titleTamil,
          song.titleEnglish,
          song.lyricsText,
          song.lyricsThanglish,
          song.chords,
        ];
        return fields.some((f) => typeof f === "string" && f.toLowerCase().includes(query));
      });
    }

    if (sort === "oldest") {
      filtered.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    } else if (sort === "alphabetical") {
      filtered.sort((a, b) => {
        const labelA = (a.titleEnglish || a.titleTamil || a.title || "").toLowerCase();
        const labelB = (b.titleEnglish || b.titleTamil || b.title || "").toLowerCase();
        return labelA.localeCompare(labelB);
      });
    } else {
      filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    return filtered;
  } catch {
    return [];
  }
}

export async function getOfflineSongById(id) {
  if (!id) return null;
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORES.SONG_LYRICS, "readonly");
    const song = await requestToPromise(tx.objectStore(STORES.SONG_LYRICS).get(id));
    return song || null;
  } catch {
    return null;
  }
}
