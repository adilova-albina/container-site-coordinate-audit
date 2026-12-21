import type { Store, Submission } from '../types';

const KEY = 'kontur-store-v2';
const LEGACY_POINTS = 'kontur-confirmations-v1';
const LEGACY_REVIEWS = 'kontur-review-cases-v1';

const empty = (): Store => ({ submissions: {}, requests: [] });

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Переносит данные из первой версии прототипа: они попадают оператору на проверку. */
function migrateLegacy(): Store {
  const store = empty();
  const points = readJson<Record<string, { lat: number; lon: number; accuracy: number; confirmedAt: string; comment: string }>>(LEGACY_POINTS) ?? {};
  const reviews = readJson<Record<string, { reason: string; comment: string; createdAt: string }>>(LEGACY_REVIEWS) ?? {};
  for (const [n, c] of Object.entries(points)) {
    store.submissions[n] = {
      kind: 'POINT',
      fix: { lat: c.lat, lon: c.lon, accuracy: c.accuracy, measuredAt: c.confirmedAt },
      comment: c.comment ?? '',
      submittedAt: c.confirmedAt,
      shiftM: null,
      flags: ['Перенесено из v1: фото не было'],
      review: 'PENDING',
      attempts: 1,
    } satisfies Submission;
  }
  for (const [n, r] of Object.entries(reviews)) {
    if (store.submissions[n]) continue;
    store.submissions[n] = { kind: 'ISSUE', reason: r.reason, comment: r.comment ?? '', submittedAt: r.createdAt, shiftM: null, flags: [], review: 'PENDING', attempts: 1 };
  }
  return store;
}

export function loadStore(): Store {
  const saved = readJson<Store>(KEY);
  if (saved && saved.submissions && Array.isArray(saved.requests)) return saved;
  return migrateLegacy();
}

/** Возвращает false, если браузер не смог сохранить (например, переполнено хранилище). */
export function saveStore(store: Store): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function clearStore() {
  [KEY, LEGACY_POINTS, LEGACY_REVIEWS].forEach((k) => localStorage.removeItem(k));
}

export function storageUsageKb() {
  const raw = localStorage.getItem(KEY) ?? '';
  return Math.round((raw.length * 2) / 1024);
}
