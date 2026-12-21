import type { Store } from '../types';
import { platforms } from './data';
import { STATE_META, stateOf } from './rules';

type Cell = string | number | null | undefined;

/** Экранирование для Excel: кавычки, разделитель «;» и защита от формул (CSV injection). */
function cell(v: Cell) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** UTF-8 с BOM, «;» и CRLF — Excel открывает кириллицу без «кракозябр». */
export function toCsv(rows: Cell[][]) {
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

export type CsvScope = 'ACCEPTED' | 'ALL';

const coord = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toFixed(6));

export function buildPointsCsv(store: Store, scope: CsvScope) {
  const header = ['number', 'address', 'zone', 'company', 'status', 'lat', 'lon', 'accuracy_m', 'old_lat', 'old_lon', 'shift_m', 'measured_at', 'submitted_at', 'reviewed_at', 'photo', 'reason', 'comment', 'operator_note'];
  const rows: Cell[][] = [header];
  for (const p of platforms) {
    const s = store.submissions[p.number];
    if (!s) continue;
    if (scope === 'ACCEPTED' && !(s.kind === 'POINT' && s.review === 'ACCEPTED')) continue;
    rows.push([
      p.number,
      p.address,
      p.zone,
      p.company,
      STATE_META[stateOf(p, s)].label,
      coord(s.fix?.lat),
      coord(s.fix?.lon),
      s.fix ? Math.round(s.fix.accuracy * 10) / 10 : '',
      coord(p.lat),
      coord(p.lon),
      s.shiftM ?? '',
      s.fix?.measuredAt,
      s.submittedAt,
      s.reviewedAt,
      s.photo ? 'да' : 'нет',
      s.reason,
      s.comment,
      s.reviewNote,
    ]);
  }
  if (scope === 'ALL') {
    for (const r of store.requests) {
      rows.push([
        r.assignedNumber ?? `заявка ${r.id}`,
        r.address,
        '',
        r.company,
        r.review === 'ACCEPTED' ? 'Новая площадка: заведена' : r.review === 'REJECTED' ? 'Новая площадка: отклонена' : 'Новая площадка: у оператора',
        coord(r.fix.lat),
        coord(r.fix.lon),
        Math.round(r.fix.accuracy * 10) / 10,
        '',
        '',
        '',
        r.fix.measuredAt,
        r.submittedAt,
        r.reviewedAt,
        'да',
        '',
        r.comment,
        r.reviewNote,
      ]);
    }
  }
  return { csv: toCsv(rows), count: rows.length - 1, preview: rows.slice(0, 4) };
}

export function downloadText(text: string, filename: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
