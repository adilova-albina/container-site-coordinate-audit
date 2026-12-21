import type { Fix, Platform, State, Submission } from '../types';
import { isShared } from './data';

/**
 * Правила подтверждения. Значения согласованы с ответами руководителя:
 * телефон и трекер дают точность порядка 20 м, фото обязательно и должно быть чётким,
 * итоговую проверку делает оператор.
 */
export const RULES = {
  /** Максимальная погрешность GPS телефона для подтверждения, м. */
  maxAccuracy: 20,
  /** Замер старше этого считается устаревшим, мин. */
  maxFixAgeMin: 3,
  /** Максимальная ошибка приблизительной точки реестра, м. Дальше — нужен комментарий. */
  registryError: 400,
  /** Дальше этого расстояния от точки реестра подтвердить нельзя — только «Проблема». */
  hardLimit: 1000,
  /** Радиус зачёта вывоза в системе контроля, м. */
  pickupRadius: 100,
  /** Две площадки пары не могут стоять ближе, м. */
  pairSeparation: 15,
  /** Ниже этой резкости фото считается размытым. */
  minSharpness: 40,
  /** Фото, созданное раньше, чем столько минут назад, — вероятно из галереи. */
  maxPhotoAgeMin: 15,
} as const;

export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(h)));
}

export const registryPoint = (p: Platform) =>
  p.lat !== null && p.lon !== null ? { lat: p.lat, lon: p.lon } : null;

export function shiftFromRegistry(p: Platform, fix: Fix | undefined | null) {
  const old = registryPoint(p);
  return old && fix ? distanceM(old, fix) : null;
}

export const fixAgeMin = (fix: Fix) => (Date.now() - new Date(fix.measuredAt).getTime()) / 60000;

export function formatDistance(m: number | null | undefined) {
  if (m === null || m === undefined) return '—';
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} км` : `${m} м`;
}

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/* ---------- Состояние площадки ---------- */
export function stateOf(p: Platform, sub: Submission | undefined): State {
  if (sub) {
    if (sub.review === 'REJECTED') return 'REVISIT';
    if (sub.kind === 'POINT') return sub.review === 'ACCEPTED' ? 'CONFIRMED' : 'PENDING';
    return sub.review === 'ACCEPTED' ? 'EXCLUDED' : 'ISSUE';
  }
  if (isShared(p.number)) return 'SHARED';
  return p.coordinateStatus === 'NONE' ? 'NONE' : 'APPROXIMATE';
}

export const STATE_META: Record<State, { label: string; color: string; todo: boolean }> = {
  SHARED: { label: 'Общая точка', color: '#e5484d', todo: true },
  NONE: { label: 'Нет координат', color: '#f59e0b', todo: true },
  APPROXIMATE: { label: 'Приблизительная', color: '#3b82f6', todo: true },
  REVISIT: { label: 'Повторный выезд', color: '#d6409f', todo: true },
  PENDING: { label: 'У оператора', color: '#8b5cf6', todo: false },
  ISSUE: { label: 'Проблема у оператора', color: '#64748b', todo: false },
  CONFIRMED: { label: 'Подтверждена', color: '#12a150', todo: false },
  EXCLUDED: { label: 'Исключение', color: '#94a3b8', todo: false },
};

/* ---------- Проверки, которые видит и обходчик, и оператор ---------- */
export type CheckLevel = 'ok' | 'warn' | 'fail' | 'idle';
export interface Check {
  id: string;
  level: CheckLevel;
  title: string;
  detail: string;
}

export function evaluate(params: {
  platform: Platform;
  fix: Fix | null | undefined;
  hasPhoto: boolean;
  sharpness?: number;
  photoAgeMin?: number | null;
  comment: string;
  partnerFixes: { number: string; fix: Fix }[];
  revisit: boolean;
  live: boolean;
}): { checks: Check[]; canSubmit: boolean; needComment: boolean } {
  const { platform, fix, hasPhoto, sharpness, photoAgeMin, comment, partnerFixes, revisit, live } = params;
  const checks: Check[] = [];
  let needComment = revisit;

  if (!fix) {
    checks.push({ id: 'geo', level: 'idle', title: 'Геопозиция', detail: 'Нажмите «Я на месте»' });
  } else {
    checks.push({
      id: 'geo',
      level: fix.accuracy <= RULES.maxAccuracy ? 'ok' : 'fail',
      title: `Точность ±${Math.round(fix.accuracy)} м`,
      detail: fix.accuracy <= RULES.maxAccuracy ? `не хуже ${RULES.maxAccuracy} м` : `нужно ≤ ${RULES.maxAccuracy} м — выйдите на открытое место`,
    });
    if (live) {
      const age = fixAgeMin(fix);
      checks.push({
        id: 'age',
        level: age <= RULES.maxFixAgeMin ? 'ok' : 'fail',
        title: 'Свежий замер',
        detail: age <= RULES.maxFixAgeMin ? 'сделан только что' : `замеру ${Math.round(age)} мин — повторите`,
      });
    }
    const shift = shiftFromRegistry(platform, fix);
    if (shift === null) {
      checks.push({ id: 'shift', level: 'ok', title: 'Первая точка', detail: 'в реестре координат не было' });
    } else if (shift > RULES.hardLimit) {
      checks.push({ id: 'shift', level: 'fail', title: `${formatDistance(shift)} от точки реестра`, detail: 'слишком далеко — сообщите о проблеме «адрес не совпадает»' });
    } else if (shift > RULES.registryError) {
      needComment = true;
      checks.push({ id: 'shift', level: 'warn', title: `${formatDistance(shift)} от точки реестра`, detail: `больше обычной ошибки ${RULES.registryError} м — поясните в комментарии` });
    } else {
      checks.push({
        id: 'shift',
        level: 'ok',
        title: `Сдвиг ${formatDistance(shift)}`,
        detail: shift > RULES.pickupRadius ? `больше радиуса зачёта ${RULES.pickupRadius} м — вывоз здесь не засчитывался` : `в пределах радиуса зачёта ${RULES.pickupRadius} м`,
      });
    }
    for (const pf of partnerFixes) {
      const d = distanceM(pf.fix, fix);
      if (d < RULES.pairSeparation) {
        needComment = true;
        checks.push({ id: `pair-${pf.number}`, level: 'warn', title: `Рядом с ${pf.number}: ${d} м`, detail: 'точки пары почти совпадают — опишите, чем площадки отличаются' });
      } else {
        checks.push({ id: `pair-${pf.number}`, level: 'ok', title: `Разведена с ${pf.number}`, detail: `${formatDistance(d)} между площадками пары` });
      }
    }
  }

  if (!hasPhoto) {
    checks.push({ id: 'photo', level: fix ? 'fail' : 'idle', title: 'Фото площадки', detail: 'обязательно: без фото вывоз не засчитывается' });
  } else {
    const blurry = sharpness !== undefined && sharpness < RULES.minSharpness;
    const old = photoAgeMin !== null && photoAgeMin !== undefined && photoAgeMin > RULES.maxPhotoAgeMin;
    checks.push({
      id: 'photo',
      level: blurry || old ? 'warn' : 'ok',
      title: blurry ? 'Фото может быть размытым' : old ? 'Фото снято не сейчас' : 'Фото чёткое',
      detail: blurry ? 'переснимите, чтобы были видны контейнеры' : old ? `файл создан ${Math.round(photoAgeMin!)} мин назад` : 'контейнеры видны, штамп времени и координат добавлен',
    });
  }

  if (isShared(platform.number)) needComment = true;
  if (needComment) {
    checks.push({
      id: 'comment',
      level: comment.trim().length >= 5 ? 'ok' : fix ? 'fail' : 'idle',
      title: 'Комментарий',
      detail: revisit ? 'обязателен: что изменилось после возврата' : isShared(platform.number) ? 'обязателен: чем отличается от площадки-пары' : 'обязателен для этой ситуации',
    });
  }

  const canSubmit = Boolean(fix) && checks.every((c) => c.level === 'ok' || c.level === 'warn');
  return { checks, canSubmit, needComment };
}
