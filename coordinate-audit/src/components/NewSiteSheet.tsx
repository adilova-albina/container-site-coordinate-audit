import { useState } from 'react';
import type { Photo, SiteRequest } from '../types';
import { companies, platforms } from '../lib/data';
import { distanceM, formatDistance, RULES } from '../lib/rules';
import { processPhoto } from '../lib/photo';
import { useGeo } from '../lib/useGeo';
import { AccuracyMeter } from './FieldPanel';

interface Props {
  onClose: () => void;
  onSubmit: (r: Omit<SiteRequest, 'id' | 'submittedAt' | 'review'>) => void;
  toast: (text: string, tone?: 'ok' | 'error') => void;
}

/** Заявка экипажа на площадку, которой нет в реестре (ответ руководителя, п. 8). */
export function NewSiteSheet({ onClose, onSubmit, toast }: Props) {
  const geo = useGeo();
  const [address, setAddress] = useState('');
  const [containers, setContainers] = useState(2);
  const [company, setCompany] = useState(companies[0]);
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const fix = geo.fix;

  const nearest = fix
    ? platforms
        .filter((p) => p.lat !== null && p.lon !== null)
        .map((p) => ({ p, d: distanceM(fix, { lat: p.lat!, lon: p.lon! }) }))
        .sort((a, b) => a.d - b.d)[0]
    : null;

  const ready = Boolean(fix && fix.accuracy <= RULES.maxAccuracy && photo && address.trim().length >= 3);

  async function onPhoto(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      setPhoto(await processPhoto(file, ['Новая площадка', `${new Date().toLocaleString('ru-RU')}${fix ? ` · ${fix.lat.toFixed(6)}, ${fix.lon.toFixed(6)} ±${Math.round(fix.accuracy)} м` : ''}`]));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось обработать фото', 'error');
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    if (!fix || !photo || !ready) return;
    geo.stop();
    onSubmit({ fix, photo, address: address.trim(), containers, company, comment: comment.trim() });
  }

  return (
    <div className="sheetBackdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="newsite-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheetGrip" />
        <header className="sheetHead">
          <div>
            <div className="eyebrow">Заявка оператору</div>
            <h2 id="newsite-title">Новая площадка на карте</h2>
            <p>Площадки нет в маршрутном листе? Отметьте её — оператор проверит и заведёт в CRM.</p>
          </div>
          <button className="iconBtn closeBtn" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </header>

        <div className="sheetBody">
          <button className={`btn geoBtn ${geo.status === 'locating' ? 'locating' : ''}`} onClick={geo.status === 'locating' ? () => geo.stop() : geo.start}>
            <span className="geoPulse" />
            {geo.status === 'locating' ? 'Уточняем позицию…' : fix ? 'Повторить замер' : 'Я у новой площадки'}
          </button>
          {fix && <AccuracyMeter accuracy={fix.accuracy} />}
          {geo.error && <div className="callout danger">{geo.error}</div>}
          {nearest && nearest.d < 60 && (
            <div className="callout warn">
              В {formatDistance(nearest.d)} уже есть площадка {nearest.p.number} ({nearest.p.address}). Убедитесь, что это не она.
            </div>
          )}

          <label className="formField">
            <span>Адрес или ориентир *</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="ул. Примерная, 12, во дворе у трансформаторной" />
          </label>
          <div className="fieldRow">
            <label className="formField">
              <span>Контейнеров</span>
              <input type="number" min={1} max={20} value={containers} onChange={(e) => setContainers(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
            </label>
            <label className="formField">
              <span>Перевозчик</span>
              <select value={company} onChange={(e) => setCompany(e.target.value)}>
                {companies.map((c) => (
                  <option key={c} value={c}>
                    {c.replace('ТОО ', '')}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={`photoDrop ${!fix ? 'disabled' : ''}`}>
            <input type="file" accept="image/*" capture="environment" disabled={!fix || busy} onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            {photo ? (
              <img src={photo.dataUrl} alt="Фото новой площадки" />
            ) : (
              <span>
                <b>{busy ? 'Обрабатываем…' : '📷 Фото площадки *'}</b>
                <small>{fix ? 'Обязательно: без фото заявку не примут' : 'Сначала определите геопозицию'}</small>
              </span>
            )}
          </label>
          <label className="formField">
            <span>Комментарий</span>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Кто пользуется, как подъехать мусоровозу…" />
          </label>
        </div>
        <footer className="actionBar">
          <button className="btn ghost" onClick={onClose}>
            Отмена
          </button>
          <button className="btn primary" disabled={!ready} onClick={submit}>
            Отправить заявку →
          </button>
        </footer>
      </section>
    </div>
  );
}
