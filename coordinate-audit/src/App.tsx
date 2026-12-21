import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Fix, Photo, Role, SiteRequest, Store, Submission } from './types';
import { byNumber, partnersOf, platforms, route, routeRank, sharedGroups } from './lib/data';
import { evaluate, registryPoint, shiftFromRegistry, STATE_META, stateOf } from './lib/rules';
import { clearStore, loadStore, saveStore, storageUsageKb } from './lib/storage';
import { useGeo } from './lib/useGeo';
import { PlatformList, type Filters } from './components/PlatformList';
import { FieldPanel } from './components/FieldPanel';
import { MapView, type MapPoint } from './components/MapView';
import { OperatorView, type Decision } from './components/OperatorView';
import { NewSiteSheet } from './components/NewSiteSheet';
import { CsvModal } from './components/CsvModal';

type Toast = { id: number; text: string; tone: 'ok' | 'error' };

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

export default function App() {
  const [store, setStore] = useState<Store>(loadStore);
  const [role, setRole] = useState<Role>('FIELD');
  const [filters, setFilters] = useState<Filters>({ status: 'TODO', zone: 'ALL', company: 'ALL', query: '', sort: 'ROUTE' });
  const [selected, setSelected] = useState<string>(route[0].number);
  const [mobileTab, setMobileTab] = useState<'LIST' | 'MAP'>('LIST');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [newSite, setNewSite] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [lastFix, setLastFix] = useState<Fix | null>(null);
  const geo = useGeo();
  const mobile = useMedia('(max-width: 899px)');

  useEffect(() => {
    if (geo.fix) setLastFix(geo.fix);
  }, [geo.fix]);

  const toast = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  /** Сохраняем в localStorage; если не вышло — состояние не меняем, чтобы не вводить в заблуждение. */
  function commit(next: Store) {
    if (!saveStore(next)) {
      toast('Не удалось сохранить: память браузера заполнена. Выгрузите CSV и попросите оператора принять точки.', 'error');
      return false;
    }
    setStore(next);
    return true;
  }

  // Замер привязан к выбранной площадке: при смене площадки он сбрасывается,
  // чтобы позицию у одной площадки нельзя было отправить для другой.
  const { reset: resetGeo } = geo;
  const select = useCallback(
    (n: string) => {
      if (n !== selected) resetGeo();
      setSelected(n);
      if (mobile) setSheetOpen(true);
    },
    [resetGeo, mobile, selected],
  );

  const platform = byNumber.get(selected)!;
  const submission = store.submissions[selected];
  const partnerFixes = partnersOf(selected).flatMap((n) => {
    const s = store.submissions[n];
    return s?.kind === 'POINT' && s.fix && s.review !== 'REJECTED' ? [{ number: n, fix: s.fix }] : [];
  });

  function submitPoint({ fix, photo, comment }: { fix: Fix; photo: Photo; comment: string }) {
    const prev = store.submissions[selected];
    const { checks } = evaluate({ platform, fix, hasPhoto: true, sharpness: photo.sharpness, photoAgeMin: photo.fileAgeMin, comment, partnerFixes, revisit: prev?.review === 'REJECTED', live: true });
    const sub: Submission = {
      kind: 'POINT',
      fix,
      photo,
      comment,
      submittedAt: new Date().toISOString(),
      shiftM: shiftFromRegistry(platform, fix),
      flags: checks.filter((c) => c.level === 'warn').map((c) => `${c.title}: ${c.detail}`),
      review: 'PENDING',
      attempts: (prev?.attempts ?? 0) + 1,
    };
    if (commit({ ...store, submissions: { ...store.submissions, [selected]: sub } })) {
      geo.reset();
      toast(`${selected}: точка и фото отправлены оператору`);
    }
  }

  function submitIssue({ reason, comment, photo, fix }: { reason: string; comment: string; photo?: Photo; fix?: Fix }) {
    const prev = store.submissions[selected];
    const sub: Submission = { kind: 'ISSUE', reason, comment, photo, fix, submittedAt: new Date().toISOString(), shiftM: shiftFromRegistry(platform, fix), flags: [], review: 'PENDING', attempts: (prev?.attempts ?? 0) + 1 };
    if (commit({ ...store, submissions: { ...store.submissions, [selected]: sub } })) {
      geo.reset();
      toast(`${selected}: проблема передана оператору`);
    }
  }

  function withdraw() {
    const next = { ...store.submissions };
    delete next[selected];
    if (commit({ ...store, submissions: next })) toast('Отправка отозвана — можно переснять');
  }

  function decideSubmission(n: string, d: Decision, note: string) {
    const s = store.submissions[n];
    if (!s) return;
    if (commit({ ...store, submissions: { ...store.submissions, [n]: { ...s, review: d, reviewNote: note || undefined, reviewedAt: new Date().toISOString() } } }))
      toast(d === 'ACCEPTED' ? `${n}: ${s.kind === 'POINT' ? 'точка внесена в реестр' : 'исключение подтверждено'}` : `${n}: возвращено на повторный выезд`);
  }

  function decideRequest(id: string, d: Decision, note: string) {
    const accepted = store.requests.filter((r) => r.assignedNumber).length;
    const requests = store.requests.map((r) =>
      r.id === id ? { ...r, review: d, reviewNote: note || undefined, reviewedAt: new Date().toISOString(), assignedNumber: d === 'ACCEPTED' ? `N-${String(accepted + 1).padStart(4, '0')}` : undefined } : r,
    );
    if (commit({ ...store, requests })) toast(d === 'ACCEPTED' ? 'Площадка заведена в CRM' : 'Заявка отклонена');
  }

  function submitRequest(r: Omit<SiteRequest, 'id' | 'submittedAt' | 'review'>) {
    const req: SiteRequest = { ...r, id: Date.now().toString(36), submittedAt: new Date().toISOString(), review: 'PENDING' };
    if (commit({ ...store, requests: [...store.requests, req] })) {
      setNewSite(false);
      toast('Заявка на новую площадку отправлена оператору');
    }
  }

  function resetDemo() {
    if (!window.confirm('Удалить все результаты выездов, заявки и решения оператора в этом браузере? Действие необратимо.')) return;
    clearStore();
    setStore({ submissions: {}, requests: [] });
    geo.reset();
    toast('Демо-данные очищены');
  }

  /* ---------- Сводка ---------- */
  const stats = useMemo(() => {
    const st = platforms.map((p) => stateOf(p, store.submissions[p.number]));
    const count = (...s: string[]) => st.filter((x) => s.includes(x)).length;
    return {
      todo: st.filter((s) => STATE_META[s].todo).length,
      shared: count('SHARED'),
      none: count('NONE'),
      approx: count('APPROXIMATE'),
      revisit: count('REVISIT'),
      pending: count('PENDING', 'ISSUE') + store.requests.filter((r) => r.review === 'PENDING').length,
      confirmed: count('CONFIRMED'),
    };
  }, [store]);
  const donePct = Math.round((stats.confirmed / platforms.length) * 100);

  /* ---------- Карта обходчика ---------- */
  const points: MapPoint[] = useMemo(() => {
    const pts: MapPoint[] = [];
    for (const p of platforms) {
      const s = store.submissions[p.number];
      const pt = s?.fix ?? registryPoint(p);
      if (!pt) continue;
      const st = stateOf(p, s);
      pts.push({
        key: p.number,
        lat: pt.lat,
        lon: pt.lon,
        color: STATE_META[st].color,
        label: String(routeRank.get(p.number)),
        title: `№${routeRank.get(p.number)} · ${p.number} · ${p.address} · ${STATE_META[st].label}`,
        ring: st === 'SHARED',
        dim: !STATE_META[st].todo,
      });
    }
    return pts;
  }, [store]);
  const selPoint = submission?.fix ?? registryPoint(platform) ?? geo.fix;
  const focus: [number, number] | null = selPoint ? [selPoint.lat, selPoint.lon] : null;
  const old = registryPoint(platform);
  const fieldShift = submission?.fix ? { from: old ? ([old.lat, old.lon] as [number, number]) : null, to: [submission.fix.lat, submission.fix.lon] as [number, number] } : null;

  const panel = (
    <FieldPanel
      key={selected}
      platform={platform}
      submission={submission}
      partnerFixes={partnerFixes}
      geo={geo}
      onSubmitPoint={submitPoint}
      onSubmitIssue={submitIssue}
      onWithdraw={withdraw}
      onSelect={select}
      onClose={mobile ? () => setSheetOpen(false) : undefined}
      toast={toast}
    />
  );

  return (
    <div className={`app role-${role.toLowerCase()}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brandMark">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
              <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" fill="currentColor" />
            </svg>
          </span>
          <span>
            <b>Контур</b>
            <small>уточнение площадок</small>
          </span>
        </div>
        <div className="roleSwitch" role="tablist" aria-label="Роль">
          <button role="tab" aria-selected={role === 'FIELD'} className={role === 'FIELD' ? 'active' : ''} onClick={() => setRole('FIELD')}>
            <span>📱</span> Обходчик
          </button>
          <button role="tab" aria-selected={role === 'OPERATOR'} className={role === 'OPERATOR' ? 'active' : ''} onClick={() => setRole('OPERATOR')}>
            <span>🖥</span> Оператор
            {stats.pending > 0 && <em>{stats.pending}</em>}
          </button>
        </div>
        <div className="topActions">
          {role === 'FIELD' && (
            <button className="btn ghost hideMobile" onClick={() => setNewSite(true)}>
              ＋ Новая площадка
            </button>
          )}
          <button className="btn dark" onClick={() => setCsvOpen(true)}>
            ↓ <span className="hideMobile">Выгрузить</span> CSV
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="heroText">
          <div className="eyebrow light">Акимат · контроль вывоза ТКО</div>
          <h1>{role === 'FIELD' ? 'Маршрут уточнения точек' : 'Проверка результатов выезда'}</h1>
          <p>
            {role === 'FIELD'
              ? 'Экипаж перевозчика встаёт у контейнеров, снимает GPS-точку и обязательное фото. Без точной точки трекер не видит вывоз — и открывается ложное нарушение.'
              : 'Оператор сверяет фото, точность и сдвиг точки, затем вносит координату в реестр. В CSV для реестра уходят только принятые точки.'}
          </p>
        </div>
        <div className="heroStats">
          <div className="ring" style={{ ['--p' as string]: donePct }}>
            <div>
              <b>{stats.confirmed}</b>
              <small>из {platforms.length}</small>
            </div>
          </div>
          <div className="kpis">
            <Kpi color={STATE_META.SHARED.color} value={stats.shared} label="общих точек" hint={`${sharedGroups.length} пары`} />
            <Kpi color={STATE_META.NONE.color} value={stats.none} label="без координат" />
            <Kpi color={STATE_META.APPROXIMATE.color} value={stats.approx} label="приблизительных" />
            <Kpi color={STATE_META.PENDING.color} value={stats.pending} label="у оператора" />
            <Kpi color={STATE_META.REVISIT.color} value={stats.revisit} label="на повторный" />
            <Kpi color={STATE_META.CONFIRMED.color} value={stats.confirmed} label="в реестре" />
          </div>
        </div>
      </section>

      {role === 'FIELD' ? (
        <>
          {mobile && (
            <nav className="mobileTabs">
              <button className={mobileTab === 'LIST' ? 'active' : ''} onClick={() => setMobileTab('LIST')}>
                ☰ Маршрут <span>{stats.todo}</span>
              </button>
              <button className={mobileTab === 'MAP' ? 'active' : ''} onClick={() => setMobileTab('MAP')}>
                ⌖ Карта
              </button>
            </nav>
          )}
          <main className={`field ${mobile ? `mobile-${mobileTab.toLowerCase()}` : ''}`}>
            <PlatformList store={store} filters={filters} setFilters={setFilters} selected={selected} onSelect={select} lastFix={lastFix} />
            <div className="mapCard">
              <MapView points={points} selectedKey={selected} onSelect={select} fix={geo.fix} shift={fieldShift} focus={focus} visible={!mobile || mobileTab === 'MAP'} />
              <div className="mapLegend">
                {(['SHARED', 'APPROXIMATE', 'REVISIT', 'PENDING', 'CONFIRMED'] as const).map((s) => (
                  <span key={s}>
                    <i style={{ background: STATE_META[s].color }} />
                    {STATE_META[s].label}
                  </span>
                ))}
                <span className="legendNote">{stats.none} без координат — только в списке</span>
              </div>
            </div>
            {!mobile && panel}
          </main>
          {mobile && (
            <button className="fab" onClick={() => setNewSite(true)} aria-label="Новая площадка">
              ＋
            </button>
          )}
          {mobile && sheetOpen && (
            <div className="sheetBackdrop" onClick={(e) => { if (e.target === e.currentTarget) (() => setSheetOpen(false))(); }}>
              <div className="sheet detailSheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheetGrip" />
                {panel}
              </div>
            </div>
          )}
        </>
      ) : (
        <OperatorView store={store} onDecideSubmission={decideSubmission} onDecideRequest={decideRequest} />
      )}

      <footer className="footer">
        <span>Контур · прототип · данные учебные</span>
        <span>
          Хранится в этом браузере: {storageUsageKb()} КБ ·{' '}
          <button className="linkBtn" onClick={resetDemo}>
            очистить демо-данные
          </button>
        </span>
      </footer>

      {newSite && <NewSiteSheet onClose={() => setNewSite(false)} onSubmit={submitRequest} toast={toast} />}
      {csvOpen && (
        <CsvModal
          store={store}
          onClose={() => setCsvOpen(false)}
          onDone={(n) => {
            setCsvOpen(false);
            toast(`CSV скачан: ${n} строк`);
          }}
        />
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.tone === 'ok' ? '✓' : '!'} {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function Kpi({ color, value, label, hint }: { color: string; value: number; label: string; hint?: string }) {
  return (
    <div className="kpi" style={{ ['--c' as string]: color }}>
      <i />
      <b>{value}</b>
      <small>
        {label}
        {hint && <em> · {hint}</em>}
      </small>
    </div>
  );
}
