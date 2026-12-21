import { useMemo, useState } from 'react';
import type { Store } from '../types';
import { byNumber, partnersOf, platforms, zones } from '../lib/data';
import { evaluate, formatDateTime, formatDistance, registryPoint, STATE_META, stateOf } from '../lib/rules';
import { Checklist } from './Checklist';
import { MapView, type MapPoint } from './MapView';

export type Decision = 'ACCEPTED' | 'REJECTED';
type Tab = 'POINTS' | 'ISSUES' | 'REQUESTS' | 'HISTORY';
type Item = { key: string; kind: 'POINT' | 'ISSUE' | 'REQUEST'; title: string; sub: string; at: string; review: string };

interface Props {
  store: Store;
  onDecideSubmission: (number: string, d: Decision, note: string) => void;
  onDecideRequest: (id: string, d: Decision, note: string) => void;
}

export function OperatorView({ store, onDecideSubmission, onDecideRequest }: Props) {
  const [tab, setTab] = useState<Tab>('POINTS');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [zoom, setZoom] = useState(false);

  const items = useMemo(() => {
    const out: Record<Tab, Item[]> = { POINTS: [], ISSUES: [], REQUESTS: [], HISTORY: [] };
    for (const [n, s] of Object.entries(store.submissions)) {
      const p = byNumber.get(n);
      if (!p) continue;
      const item: Item = { key: `sub:${n}`, kind: s.kind, title: n, sub: s.kind === 'ISSUE' ? s.reason ?? 'Проблема' : p.address, at: s.submittedAt, review: s.review };
      if (s.review !== 'PENDING') out.HISTORY.push(item);
      else out[s.kind === 'POINT' ? 'POINTS' : 'ISSUES'].push(item);
    }
    for (const r of store.requests) {
      const item: Item = { key: `req:${r.id}`, kind: 'REQUEST', title: r.assignedNumber ?? 'Новая площадка', sub: r.address, at: r.submittedAt, review: r.review };
      if (r.review === 'PENDING') out.REQUESTS.push(item);
      else out.HISTORY.push(item);
    }
    (Object.keys(out) as Tab[]).forEach((k) => out[k].sort((a, b) => (k === 'HISTORY' ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at))));
    return out;
  }, [store]);

  const list = items[tab];
  const activeKey = selectedKey && list.some((i) => i.key === selectedKey) ? selectedKey : list[0]?.key ?? null;
  const [kind, id] = activeKey ? (activeKey.split(/:(.*)/s) as [string, string]) : ['', ''];
  const sub = kind === 'sub' ? store.submissions[id] : undefined;
  const platform = kind === 'sub' ? byNumber.get(id) : undefined;
  const request = kind === 'req' ? store.requests.find((r) => r.id === id) : undefined;

  const evalResult =
    platform && sub && sub.kind === 'POINT'
      ? evaluate({
          platform,
          fix: sub.fix,
          hasPhoto: Boolean(sub.photo),
          sharpness: sub.photo?.sharpness,
          photoAgeMin: sub.photo?.fileAgeMin,
          comment: sub.comment,
          partnerFixes: partnersOf(platform.number).flatMap((n) => {
            const f = store.submissions[n]?.fix;
            return f && store.submissions[n].kind === 'POINT' ? [{ number: n, fix: f }] : [];
          }),
          revisit: sub.attempts > 1,
          live: false,
        })
      : null;

  const points: MapPoint[] = useMemo(() => {
    const pts: MapPoint[] = [];
    for (const p of platforms) {
      const s = store.submissions[p.number];
      const pt = s?.fix ?? registryPoint(p);
      if (!pt) continue;
      const st = stateOf(p, s);
      pts.push({ key: `sub:${p.number}`, lat: pt.lat, lon: pt.lon, color: STATE_META[st].color, label: '', title: `${p.number} · ${STATE_META[st].label}`, dim: !s });
    }
    for (const r of store.requests) {
      if (r.review === 'REJECTED') continue;
      pts.push({ key: `req:${r.id}`, lat: r.fix.lat, lon: r.fix.lon, color: r.review === 'ACCEPTED' ? '#12a150' : '#0ea5e9', label: '+', title: `${r.assignedNumber ?? 'Заявка'} · ${r.address}`, ring: r.review === 'PENDING' });
    }
    return pts;
  }, [store]);

  const old = platform ? registryPoint(platform) : null;
  const target = sub?.fix ?? request?.fix;
  const shift = target ? { from: old ? ([old.lat, old.lon] as [number, number]) : null, to: [target.lat, target.lon] as [number, number] } : null;
  const focus: [number, number] | null = target ? [target.lat, target.lon] : old ? [old.lat, old.lon] : null;

  function decide(d: Decision) {
    if (d === 'REJECTED' && note.trim().length < 5) {
      alertNote();
      return;
    }
    if (sub && platform) onDecideSubmission(platform.number, d, note.trim());
    if (request) onDecideRequest(request.id, d, note.trim());
    setNote('');
    setSelectedKey(null);
  }
  const [noteError, setNoteError] = useState(false);
  function alertNote() {
    setNoteError(true);
    window.setTimeout(() => setNoteError(false), 1600);
  }

  const zoneStats = zones.map((z) => {
    const ps = platforms.filter((p) => p.zone === z);
    const done = ps.filter((p) => stateOf(p, store.submissions[p.number]) === 'CONFIRMED').length;
    const sent = ps.filter((p) => ['PENDING', 'ISSUE'].includes(stateOf(p, store.submissions[p.number]))).length;
    return { z, total: ps.length, done, sent };
  });

  const photo = sub?.photo ?? request?.photo;
  const pending = (sub && sub.review === 'PENDING') || (request && request.review === 'PENDING');

  return (
    <section className="operator">
      <aside className="queue">
        <div className="listHead">
          <div>
            <h2>Очередь проверки</h2>
            <p>Оператор проверяет фото и координаты, затем вносит точку в реестр</p>
          </div>
        </div>
        <div className="tabs">
          {(
            [
              ['POINTS', 'Точки'],
              ['ISSUES', 'Проблемы'],
              ['REQUESTS', 'Новые'],
              ['HISTORY', 'История'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => { setTab(k); setSelectedKey(null); }}>
              {label}
              <span>{items[k].length}</span>
            </button>
          ))}
        </div>
        <div className="platformList">
          {list.map((i) => (
            <button key={i.key} className={`row ${activeKey === i.key ? 'rowSelected' : ''}`} onClick={() => setSelectedKey(i.key)}>
              <span className={`queueIcon q-${i.kind}`}>{i.kind === 'POINT' ? '⌖' : i.kind === 'ISSUE' ? '!' : '+'}</span>
              <span className="rowBody">
                <span className="rowTop">
                  <b>{i.title}</b>
                  {tab === 'HISTORY' && <span className={`reviewPill review-${i.review}`}>{i.review === 'ACCEPTED' ? 'принято' : 'возврат'}</span>}
                </span>
                <span className="rowAddr">{i.sub}</span>
                <span className="rowMeta">{formatDateTime(i.at)}</span>
              </span>
            </button>
          ))}
          {!list.length && (
            <div className="empty">
              <b>Очередь пуста</b>
              <span>Когда экипаж отправит результат с телефона, он появится здесь.</span>
            </div>
          )}
        </div>
        <div className="zoneBox">
          <div className="checklistTitle">Прогресс по зонам</div>
          {zoneStats.map((s) => (
            <div key={s.z} className="zoneRow">
              <span>{s.z}</span>
              <div className="zoneTrack">
                <i style={{ width: `${(s.done / s.total) * 100}%` }} />
                <em style={{ width: `${(s.sent / s.total) * 100}%`, left: `${(s.done / s.total) * 100}%` }} />
              </div>
              <b>
                {s.done}/{s.total}
              </b>
            </div>
          ))}
        </div>
      </aside>

      <div className="opMap mapCard">
        <MapView points={points} selectedKey={activeKey} onSelect={(k) => { const t: Tab | null = k.startsWith('req:') ? (store.requests.find((r) => `req:${r.id}` === k)?.review === 'PENDING' ? 'REQUESTS' : 'HISTORY') : (() => { const s = store.submissions[k.slice(4)]; if (!s) return null; return s.review !== 'PENDING' ? 'HISTORY' : s.kind === 'POINT' ? 'POINTS' : 'ISSUES'; })(); if (t) { setTab(t); setSelectedKey(k); } }} shift={shift} focus={focus} flyOnMount />
        <div className="mapLegend">
          <span><i style={{ background: '#fff', border: '2px solid #0f172a' }} />старая точка</span>
          <span><i style={{ background: '#12a150' }} />новая точка</span>
          <span><i className="ringDot" />радиус зачёта 100 м</span>
        </div>
      </div>

      <aside className="review panel">
        {!activeKey && (
          <div className="empty big">
            <b>Нечего проверять</b>
            <span>Выберите элемент очереди слева.</span>
          </div>
        )}
        {platform && sub && (
          <>
            <header className="panelHead">
              <div className="panelHeadTop">
                <span className="stateBadge" style={{ ['--c' as string]: STATE_META[stateOf(platform, sub)].color }}>
                  <i />
                  {STATE_META[stateOf(platform, sub)].label}
                </span>
                {sub.attempts > 1 && <span className="rankBadge">попытка {sub.attempts}</span>}
              </div>
              <h2>{platform.number}</h2>
              <p className="panelAddress">{platform.address}</p>
              <div className="chips">
                <span>{platform.zone}</span>
                <span>{platform.containers} конт.</span>
                <span>{platform.norm.text}</span>
                <span>{platform.company.replace('ТОО ', '')}</span>
              </div>
              {partnersOf(platform.number).map((n) => {
                const ps = store.submissions[n];
                return (
                  <div key={n} className="callout danger">
                    <b>Пара с общей точкой: {n}.</b> {ps?.fix ? `Её точка уже снята (${ps.review === 'ACCEPTED' ? 'принята' : 'на проверке'}).` : 'Её точка ещё не снята — лучше принимать обе вместе.'}
                  </div>
                );
              })}
            </header>
            {sub.kind === 'ISSUE' && (
              <div className="callout warn">
                <b>{sub.reason}.</b> Свяжитесь с перевозчиком, уточните адрес в CRM. Координата реестра не меняется.
              </div>
            )}
            {photo && <img className="resultPhoto" src={photo.dataUrl} alt="Фото с места" onClick={() => setZoom(true)} />}
            {sub.fix && (
              <div className="resultGrid">
                <span>Новая точка</span>
                <b>
                  {sub.fix.lat.toFixed(6)}, {sub.fix.lon.toFixed(6)}
                </b>
                <span>Старая точка</span>
                <b>{old ? `${old.lat.toFixed(6)}, ${old.lon.toFixed(6)}` : 'не было'}</b>
                <span>Сдвиг</span>
                <b>{formatDistance(sub.shiftM)}</b>
                <span>Точность / замер</span>
                <b>
                  ±{Math.round(sub.fix.accuracy)} м · {formatDateTime(sub.fix.measuredAt)}
                </b>
              </div>
            )}
            {sub.comment && <p className="resultComment">«{sub.comment}»</p>}
            {sub.flags.map((f) => (
              <div key={f} className="callout warn">
                {f}
              </div>
            ))}
            {evalResult && <Checklist checks={evalResult.checks} title="Автопроверка" />}
            {sub.reviewNote && !pending && <p className="resultComment">Решение: {sub.reviewNote}</p>}
          </>
        )}
        {request && (
          <>
            <header className="panelHead">
              <div className="panelHeadTop">
                <span className="stateBadge" style={{ ['--c' as string]: '#0ea5e9' }}>
                  <i />
                  Заявка на новую площадку
                </span>
              </div>
              <h2>{request.assignedNumber ?? 'Новая площадка'}</h2>
              <p className="panelAddress">{request.address}</p>
              <div className="chips">
                <span>{request.containers} конт.</span>
                <span>{request.company.replace('ТОО ', '')}</span>
                <span>±{Math.round(request.fix.accuracy)} м</span>
              </div>
            </header>
            {photo && <img className="resultPhoto" src={photo.dataUrl} alt="Фото новой площадки" onClick={() => setZoom(true)} />}
            <div className="resultGrid">
              <span>Координаты</span>
              <b>
                {request.fix.lat.toFixed(6)}, {request.fix.lon.toFixed(6)}
              </b>
              <span>Отправлено</span>
              <b>{formatDateTime(request.submittedAt)}</b>
            </div>
            {request.comment && <p className="resultComment">«{request.comment}»</p>}
            {request.reviewNote && !pending && <p className="resultComment">Решение: {request.reviewNote}</p>}
          </>
        )}
        {pending && (
          <div className="decision">
            <textarea className={noteError ? 'shake' : ''} value={note} onChange={(e) => setNote(e.target.value)} placeholder={noteError ? 'Укажите причину возврата (от 5 символов)' : 'Комментарий оператора (обязателен при возврате)'} />
            <div className="actionBar">
              <button className="btn ghost" onClick={() => decide('REJECTED')}>
                {request ? 'Отклонить' : 'Вернуть на выезд'}
              </button>
              <button className="btn primary" onClick={() => decide('ACCEPTED')}>
                {request ? 'Завести в CRM ✓' : sub?.kind === 'ISSUE' ? 'Подтвердить исключение ✓' : 'Принять в реестр ✓'}
              </button>
            </div>
          </div>
        )}
        {zoom && photo && (
          <div className="lightbox" onClick={() => setZoom(false)}>
            <img src={photo.dataUrl} alt="Фото" />
          </div>
        )}
      </aside>
    </section>
  );
}
