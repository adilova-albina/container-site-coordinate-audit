import source from '../data/platforms.json';
import type { Platform } from '../types';

export const platforms = source.platforms as Platform[];
export const byNumber = new Map(platforms.map((p) => [p.number, p]));
export const CITY_CENTER: [number, number] = [53.2833, 69.3833];

/* ---------- Общие точки: одна координата на несколько площадок ---------- */
const groups = new Map<string, string[]>();
for (const p of platforms) {
  if (p.lat === null || p.lon === null) continue;
  const key = `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
  groups.set(key, [...(groups.get(key) ?? []), p.number]);
}
export const sharedGroups = [...groups.values()].filter((g) => g.length > 1);
const partners = new Map<string, string[]>();
for (const g of sharedGroups) for (const n of g) partners.set(n, g.filter((x) => x !== n));
export const partnersOf = (n: string) => partners.get(n) ?? [];
export const isShared = (n: string) => partners.has(n);

/* ---------- Порядок обхода ---------- */
/** Вывозов в неделю: чем чаще вывоз, тем больше ложных нарушений даёт неверная точка. */
export function weeklyVisits(p: Platform) {
  if (p.norm.per === 'DAY') return p.norm.count * 7;
  if (p.norm.per === 'MONTH') return p.norm.count / 4.3;
  return p.norm.count;
}
const groupRank = (p: Platform) => (isShared(p.number) ? 0 : p.coordinateStatus === 'NONE' ? 1 : 2);
const compare = (a: Platform, b: Platform) =>
  groupRank(a) - groupRank(b) ||
  weeklyVisits(b) - weeklyVisits(a) ||
  b.containers - a.containers ||
  a.zone.localeCompare(b.zone, 'ru') ||
  a.id - b.id;

/** Маршрут: пары с общей точкой идут подряд, чтобы осмотреть их за один заезд. */
export const route: Platform[] = (() => {
  const out: Platform[] = [];
  const placed = new Set<string>();
  for (const p of [...platforms].sort(compare)) {
    if (placed.has(p.number)) continue;
    out.push(p);
    placed.add(p.number);
    for (const n of partnersOf(p.number)) {
      const partner = byNumber.get(n);
      if (partner && !placed.has(n)) {
        out.push(partner);
        placed.add(n);
      }
    }
  }
  return out;
})();
export const routeRank = new Map(route.map((p, i) => [p.number, i + 1]));

export function priorityReason(p: Platform) {
  if (isShared(p.number)) return `Общая точка с ${partnersOf(p.number).join(', ')}`;
  const freq = p.norm.per === 'DAY' ? 'ежедневный вывоз' : p.norm.text;
  if (p.coordinateStatus === 'NONE') return `Нет координат · ${freq}`;
  return `Приблизительная точка · ${freq}`;
}

export const zones = [...new Set(platforms.map((p) => p.zone))].sort((a, b) => a.localeCompare(b, 'ru'));
export const companies = [...new Set(platforms.map((p) => p.company))].sort((a, b) => a.localeCompare(b, 'ru'));
