import { useState } from 'react';
import type { Fix, Photo, Platform, Submission } from '../types';
import { isShared, partnersOf, priorityReason, routeRank } from '../lib/data';
import { evaluate, formatDateTime, formatDistance, RULES, STATE_META, stateOf } from '../lib/rules';
import { processPhoto } from '../lib/photo';
import type { GeoStatus } from '../lib/useGeo';
import { Checklist } from './Checklist';

const ISSUE_REASONS = ['Площадка не найдена', 'Адрес не совпадает', 'Площадка перенесена', 'Доступ закрыт', 'Несколько похожих площадок', 'Небезопасно подойти'];

interface Props {
  platform: Platform;
  submission?: Submission;
  partnerFixes: { number: string; fix: Fix }[];
  geo: { fix: Fix | null; status: GeoStatus; error: string; start: () => void; stop: () => void };
  onSubmitPoint: (data: { fix: Fix; photo: Photo; comment: string }) => void;
  onSubmitIssue: (data: { reason: string; comment: string; photo?: Photo; fix?: Fix }) => void;
  onWithdraw: () => void;
  onSelect: (number: string) => void;
  onClose?: () => void;
  toast: (text: string, tone?: 'ok' | 'error') => void;
}

export function FieldPanel({ platform: p, submission, partnerFixes, geo, onSubmitPoint, onSubmitIssue, onWithdraw, onSelect, onClose, toast }: Props) {
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [issueMode, setIssueMode] = useState(false);
  const [reason, setReason] = useState('');
  const [zoom, setZoom] = useState(false);

  const state = stateOf(p, submission);
  const meta = STATE_META[state];
  const revisit = state === 'REVISIT';
  const editable = !submission || revisit;
  const fix = geo.fix;
  const { checks, canSubmit, needComment } = evaluate({
    platform: p,
    fix,
    hasPhoto: Boolean(photo),
    sharpness: photo?.sharpness,
    photoAgeMin: photo?.fileAgeMin,
    comment,
    partnerFixes,
    revisit,
    live: true,
  });

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const stamp = [
        `${p.number} · ${p.address}`,
        `${new Date().toLocaleString('ru-RU')}${fix ? ` · ${fix.lat.toFixed(6)}, ${fix.lon.toFixed(6)} ±${Math.round(fix.accuracy)} м` : ''}`,
      ];
      const ph = await processPhoto(file, stamp);
      setPhoto(ph);
      if (ph.sharpness < RULES.minSharpness) toast('Фото похоже на размытое — лучше переснять', 'error');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось обработать фото', 'error');
    } finally {
      setBusy(false);
    }
  }

  function submitPoint() {
    if (!fix || !photo) return;
    if (!canSubmit) {
      toast('Не все условия выполнены — смотрите чек-лист', 'error');
      return;
    }
    geo.stop();
    onSubmitPoint({ fix, photo, comment: comment.trim() });
  }

  function submitIssue() {
    if (!reason) return toast('Выберите причину', 'error');
    if (comment.trim().length < 5) return toast('Опишите, что увидели на месте (от 5 символов)', 'error');
    geo.stop();
    onSubmitIssue({ reason, comment: comment.trim(), photo: photo ?? undefined, fix: fix && fix.accuracy <= 50 ? fix : undefined });
  }

  const navLat = p.lat;
  const navLon = p.lon;

  return (
    <div className="panel">
      <header className="panelHead">
        <div className="panelHeadTop">
          <span className="rankBadge">№{routeRank.get(p.number)}</span>
          <span className="stateBadge" style={{ ['--c' as string]: meta.color }}>
            <i />
            {meta.label}
          </span>
          {onClose && (
            <button className="iconBtn closeBtn" onClick={onClose} aria-label="Закрыть">
              ✕
            </button>
          )}
        </div>
        <h2>{p.number}</h2>
        <p className="panelAddress">{p.address}</p>
        <div className="chips">
          <span>{p.zone}</span>
          <span>{p.containers} конт.</span>
          <span>{p.norm.text}</span>
          <span>{p.company.replace('ТОО ', '')}</span>
        </div>
        <div className="priorityLine">
          <b>Почему в маршруте:</b> {priorityReason(p)}
        </div>
        {isShared(p.number) && (
          <div className="callout danger">
            <b>Одна точка на две площадки.</b> Это разные объекты с разными адресами. Снимите точку каждой отдельно:{' '}
            {partnersOf(p.number).map((n) => (
              <button key={n} className="linkBtn" onClick={() => onSelect(n)}>
                открыть {n} →
              </button>
            ))}
          </div>
        )}
        {revisit && submission?.reviewNote && (
          <div className="callout warn">
            <b>Оператор вернул на повторный выезд:</b> {submission.reviewNote}
          </div>
        )}
        {navLat !== null && navLon !== null && (
          <a className="navLink" href={`https://yandex.kz/maps/?pt=${navLon},${navLat}&z=17&l=map`} target="_blank" rel="noreferrer">
            Проложить маршрут к старой точке ↗
          </a>
        )}
      </header>

      {!editable && submission && (
        <section className="resultCard">
          <div className="resultTitle">
            {submission.kind === 'POINT' ? 'Точка отправлена' : `Проблема: ${submission.reason}`}
            <small>{formatDateTime(submission.submittedAt)}</small>
          </div>
          {submission.photo && <img className="resultPhoto" src={submission.photo.dataUrl} alt="Фото площадки" onClick={() => setZoom(true)} />}
          {submission.fix && (
            <div className="resultGrid">
              <span>Координаты</span>
              <b>
                {submission.fix.lat.toFixed(6)}, {submission.fix.lon.toFixed(6)}
              </b>
              <span>Точность</span>
              <b>±{Math.round(submission.fix.accuracy)} м</b>
              <span>Сдвиг от реестра</span>
              <b>{formatDistance(submission.shiftM)}</b>
            </div>
          )}
          {submission.comment && <p className="resultComment">«{submission.comment}»</p>}
          <div className={`reviewState review-${submission.review}`}>
            {submission.review === 'PENDING' && 'Ждёт проверки оператором'}
            {submission.review === 'ACCEPTED' && `Принято оператором${submission.reviewedAt ? ` · ${formatDateTime(submission.reviewedAt)}` : ''}`}
          </div>
          {submission.review === 'PENDING' && (
            <button className="btn ghost wide" onClick={onWithdraw}>
              Отозвать и переснять
            </button>
          )}
        </section>
      )}

      {editable && (
        <section className="steps">
          <div className={`step ${fix ? 'stepDone' : 'stepActive'}`}>
            <div className="stepNum">1</div>
            <div className="stepBody">
              <div className="stepTitle">Встаньте у контейнеров и нажмите «Я на месте»</div>
              <button className={`btn geoBtn ${geo.status === 'locating' ? 'locating' : ''}`} onClick={geo.status === 'locating' ? () => geo.stop() : geo.start}>
                <span className="geoPulse" />
                {geo.status === 'locating' ? (fix ? 'Уточняем… нажмите, чтобы остановить' : 'Ищем спутники…') : fix ? 'Повторить замер' : 'Я на месте'}
              </button>
              {fix && (
                <div className="fixCard">
                  <AccuracyMeter accuracy={fix.accuracy} />
                  <div className="fixCoords">
                    {fix.lat.toFixed(6)}, {fix.lon.toFixed(6)}
                    <small>замер {new Date(fix.measuredAt).toLocaleTimeString('ru-RU')}</small>
                  </div>
                </div>
              )}
              {geo.status === 'done' && !fix && <div className="callout warn">Позиция не получена. Повторите на открытом месте.</div>}
              {geo.error && <div className="callout danger">{geo.error}</div>}
            </div>
          </div>

          <div className={`step ${photo ? 'stepDone' : fix ? 'stepActive' : ''}`}>
            <div className="stepNum">2</div>
            <div className="stepBody">
              <div className="stepTitle">
                Сфотографируйте площадку <em>обязательно</em>
              </div>
              <label className={`photoDrop ${!fix && !issueMode ? 'disabled' : ''} ${busy ? 'busy' : ''}`}>
                <input type="file" accept="image/*" capture="environment" disabled={(!fix && !issueMode) || busy} onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
                {photo ? (
                  <img src={photo.dataUrl} alt="Фото площадки" />
                ) : (
                  <span>
                    <b>{busy ? 'Обрабатываем…' : '📷 Сделать фото'}</b>
                    <small>{fix || issueMode ? 'Контейнеры целиком, при дневном свете, без размытия' : 'Сначала определите геопозицию'}</small>
                  </span>
                )}
              </label>
              {photo && (
                <div className="photoMeta">
                  Резкость {photo.sharpness} · штамп времени и координат добавлен
                  <button className="linkBtn" onClick={() => setPhoto(null)}>
                    удалить
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className={`step ${comment.trim().length >= 5 ? 'stepDone' : photo ? 'stepActive' : ''}`}>
            <div className="stepNum">3</div>
            <div className="stepBody">
              <label className="stepTitle" htmlFor="comment">
                Комментарий {needComment || issueMode ? <em>обязательно</em> : <span className="opt">по желанию</span>}
              </label>
              <textarea id="comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Ориентир, подъезд для машины, что не совпало с реестром…" />
            </div>
          </div>

          {!issueMode && <Checklist checks={checks} />}

          {issueMode && (
            <div className="issueBox">
              <div className="stepTitle">Что случилось?</div>
              <div className="reasonGrid">
                {ISSUE_REASONS.map((r) => (
                  <button key={r} className={reason === r ? 'active' : ''} onClick={() => setReason(r)}>
                    {r}
                  </button>
                ))}
              </div>
              <p className="hint">Координата площадки не изменится. Оператор свяжется с перевозчиком и назначит повторный выезд или исправит адрес в CRM.</p>
            </div>
          )}

          <div className="actionBar">
            {issueMode ? (
              <>
                <button className="btn ghost" onClick={() => setIssueMode(false)}>
                  Назад
                </button>
                <button className="btn danger" onClick={submitIssue} disabled={!reason}>
                  Сообщить оператору
                </button>
              </>
            ) : (
              <>
                <button className="btn ghost" onClick={() => setIssueMode(true)}>
                  Не нашли / проблема
                </button>
                <button className="btn primary" onClick={submitPoint} disabled={!canSubmit}>
                  {!fix ? 'Нужна геопозиция' : !photo ? 'Нужно фото' : canSubmit ? 'Отправить оператору →' : 'Проверьте чек-лист'}
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {zoom && submission?.photo && (
        <div className="lightbox" onClick={() => setZoom(false)}>
          <img src={submission.photo.dataUrl} alt="Фото площадки" />
        </div>
      )}
    </div>
  );
}

export function AccuracyMeter({ accuracy }: { accuracy: number }) {
  const ok = accuracy <= RULES.maxAccuracy;
  const pct = Math.max(6, Math.min(100, 100 - (accuracy / 60) * 100));
  return (
    <div className={`meter ${ok ? 'ok' : 'bad'}`}>
      <div className="meterTop">
        <b>±{Math.round(accuracy)} м</b>
        <span>{ok ? `точность достаточная (≤ ${RULES.maxAccuracy} м)` : `нужно ≤ ${RULES.maxAccuracy} м`}</span>
      </div>
      <div className="meterTrack">
        <i style={{ width: `${pct}%` }} />
        <em style={{ left: `${100 - (RULES.maxAccuracy / 60) * 100}%` }} />
      </div>
    </div>
  );
}
