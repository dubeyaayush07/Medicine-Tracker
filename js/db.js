const DB_NAME = 'medicine-tracker-db';
const DB_VERSION = 1;
const STORE_DAYS = 'days';

const VALID_SLOTS = new Set(['morning', 'afternoon', 'evening', 'night']);
let _db = null;

export async function openDB() {
  if (_db) return _db;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_DAYS)) {
        db.createObjectStore(STORE_DAYS, { keyPath: 'date' });
      }
    };
    req.onsuccess = (event) => {
      _db = event.target.result;
      resolve(_db);
    };
    req.onerror = (event) => reject(event.target.error);
  });
}

async function runTx(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_DAYS, mode);
    const store = transaction.objectStore(STORE_DAYS);
    const req = fn(store);
    if (req) {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } else {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    }
  });
}

export async function getDayRecord(dateKey) {
  const record = await runTx('readonly', (store) => store.get(dateKey));
  return {
    date: dateKey,
    morning: record?.morning || null,
    afternoon: record?.afternoon || null,
    evening: record?.evening || null,
    night: record?.night || null,
    updatedAt: record?.updatedAt || null,
  };
}

export async function setSlotStatus(dateKey, slotId, takenAtIso) {
  if (!VALID_SLOTS.has(slotId)) {
    throw new Error(`Invalid slot: ${slotId}`);
  }
  const existing = await getDayRecord(dateKey);
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    date: dateKey,
    [slotId]: takenAtIso ? { takenAt: takenAtIso } : null,
    updatedAt: nowIso,
  };
  await runTx('readwrite', (store) => store.put(updated));
  return updated;
}

export async function getAllDays() {
  const all = await runTx('readonly', (store) => store.getAll());
  return (all || []).sort((a, b) => a.date.localeCompare(b.date));
}

export async function exportAllData() {
  const days = await getAllDays();
  return {
    app: 'meri-dava',
    version: 1,
    exportedAt: new Date().toISOString(),
    days,
  };
}

function sanitizeSlot(slot) {
  if (!slot || typeof slot.takenAt !== 'string') return null;
  const d = new Date(slot.takenAt);
  return Number.isNaN(d.getTime()) ? null : { takenAt: slot.takenAt };
}

export async function importAllData(payload) {
  if (!payload || !Array.isArray(payload.days)) {
    throw new Error('Invalid backup format');
  }

  const sanitized = payload.days
    .filter((item) => item && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date))
    .map((item) => ({
      date: item.date,
      morning: sanitizeSlot(item.morning),
      afternoon: sanitizeSlot(item.afternoon),
      evening: sanitizeSlot(item.evening),
      night: sanitizeSlot(item.night),
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
    }));

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_DAYS, 'readwrite');
    const store = transaction.objectStore(STORE_DAYS);
    store.clear();
    for (const item of sanitized) {
      store.put(item);
    }
    transaction.oncomplete = () => resolve(sanitized.length);
    transaction.onerror = () => reject(transaction.error);
  });
}
