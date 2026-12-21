import { useMemo } from 'react';
import type { Fix, Platform, State, Store } from '../types';
import { companies, partnersOf, priorityReason, route, routeRank, zones } from '../lib/data';
import { distanceM, formatDistance, registryPoint, STATE_META, stateOf } from '../lib/rules';

export type ListFilter = 'TODO' | 'ALL' | 'SHARED' | 'NONE' | 'APPROXIMATE' | 'REVISIT' | 'SENT' | 'DONE';
export interface Filters {
  status: ListFilter;
  zone: string;
  company: string;
  query: string;
  sort: 'ROUTE' | 'NEAR';
}

const FILTERS: [ListFilter, string, (s: State) => boolean][] = [
  ['TODO', 'К выезду', (s) => STATE_META[s].todo],
  ['SHARED', 'Общие точки', (s) => s === 'SHARED'],
  ['NONE', 'Без координат', (s) => s === 'NONE'],
  ['APPROXIMATE', 'Приблизительные', (s) => s === 'APPROXIMATE'],
  ['REVISIT', 'Вернули', (s) => s === 'REVISIT'],
  ['SENT', 'У оператора', (s) => s === 'PENDING' || s === 'ISSUE'],
  ['DONE', 'Готово', (s) => s === 'CONFIRMED' || s === 'EXCLUDED'],
  ['ALL', 'Все', () => true],
];

interface Props {
  store: Store;
  filters: Filters;
  setFilters: (f: Filters) => void;
  selected: string | null;
  onSelect: (n: string) => void;
  lastFix: Fix | null;
}

export function PlatformList({ store, filters, setFilters, selected, onSelect, lastFix }: Props) {
  const states = useMemo(() => new Map(route.map((p) => [p.number, stateOf(p, store.submissions[p.number])])), [store]);
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });

  const base = route.filter(
    (p) =>
      (filters.zone === 'ALL' || p.zone === filters.zone) &&
      (filters.company === 'ALL' || p.company === filters.company) &&
      `${p.number} ${p.address} ${p.zone}`.toLowerCase().includes(filters.query.trim().toLowerCase()),
  );
  const test = FILTERS.find((f) => f[0] === filters.status)![2];
  let shown = base.filter((p) => test(states.get(p.number)!));

  const distTo = (p: Platform) => {
    const s = store.submissions[p.number];
    const pt = s?.fix ?? registryPoint(p);
    return lastFix && pt ? distanceM(lastFix, pt) : null;
  };
  if (filters.sort === 'NEAR' && lastFix) {
    shown = [...shown].sort((a, b) => (distTo(a) ?? Infinity) - (distTo(b) ?? Infinity));
  } else {
    // К выезду — сверху, отправленные и готовые — вниз, порядок маршрута сохраняется.
    shown = [...shown].sort((a, b) => Number(!STATE_META[states.get(a.number)!].todo) - Number(!STATE_META[states.get(b.number)!].todo) || routeRank.get(a.number)! - routeRank.get(b.number)!);
  }

  return (
    <aside className="listPanel">
      <div className="listHead">
        <div>
          <h2>Маршрут обхода</h2>
          <p>Общие точки → без координат → приблизительные; внутри — чаще вывоз и больше контейнеров</p>
        </div>
      </div>
      <div className="search">
        <span>⌕</span>
        <input value={filters.query} onChange={(e) => set({ query: e.target.value })} placeholder="Номер, адрес или зона" />
        {filters.query && (
          <button className="iconBtn" onClick={() => set({ query: '' })} aria-label="Очистить">
            ✕
          </button>
        )}
      </div>
      <div className="filterChips">
        {FILTERS.map(([key, label, fn]) => {
          const count = base.filter((p) => fn(states.get(p.number)!)).length;
          return (
            <button key={key} className={filters.status === key ? 'active' : ''} onClick={() => set({ status: key })}>
              {label}
              <span>{count}</span>
            </button>
          );
        })}
      </div>
      <div className="selects">
        <select aria-label="Зона" value={filters.zone} onChange={(e) => set({ zone: e.target.value })}>
          <option value="ALL">Все зоны</option>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
        <select aria-label="Перевозчик" value={filters.company} onChange={(e) => set({ company: e.target.value })}>
          <option value="ALL">Все перевозчики</option>
          {companies.map((c) => (
            <option key={c} value={c}>
              {c.replace('ТОО ', '')}
            </option>
          ))}
        </select>
        <div className="segmented" role="group" aria-label="Сортировка">
          <button className={filters.sort === 'ROUTE' ? 'active' : ''} onClick={() => set({ sort: 'ROUTE' })}>
            По приоритету
          </button>
          <button
            className={filters.sort === 'NEAR' ? 'active' : ''}
            onClick={() => set({ sort: 'NEAR' })}
            disabled={!lastFix}
            title={lastFix ? 'Ближайшие к последней геопозиции' : 'Сначала нажмите «Я на месте»'}
          >
            Ближайшие
          </button>
        </div>
      </div>

      <div className="platformList">
        {shown.map((p) => {
          const st = states.get(p.number)!;
          const meta = STATE_META[st];
          const pair = partnersOf(p.number);
          const d = filters.sort === 'NEAR' ? distTo(p) : null;
          return (
            <button key={p.number} className={`row ${selected === p.number ? 'rowSelected' : ''} ${meta.todo ? '' : 'rowDone'}`} onClick={() => onSelect(p.number)}>
              <span className="rowRank" style={{ ['--c' as string]: meta.color }}>
                {routeRank.get(p.number)}
              </span>
              <span className="rowBody">
                <span className="rowTop">
                  <b>{p.number}</b>
                  {pair.length > 0 && <em className="pairTag">↔ {pair.join(', ')}</em>}
                  <span className="rowState" style={{ ['--c' as string]: meta.color }}>
                    {meta.label}
                  </span>
                </span>
                <span className="rowAddr">{p.address}</span>
                <span className="rowMeta">
                  {p.zone} · {p.containers} конт. · {p.norm.text}
                  {d !== null && <b> · {formatDistance(d)}</b>}
                </span>
                {meta.todo && <span className="rowWhy">{priorityReason(p)}</span>}
              </span>
            </button>
          );
        })}
        {!shown.length && (
          <div className="empty">
            <b>Пусто</b>
            <span>{filters.status === 'TODO' ? 'Все площадки по фильтру отработаны 🎉' : 'Ничего не найдено по заданным фильтрам'}</span>
          </div>
        )}
      </div>
      <div className="listFooter">
        Показано {shown.length} из {route.length}
      </div>
    </aside>
  );
}
