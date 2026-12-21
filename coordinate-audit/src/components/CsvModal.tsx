import { useState } from 'react';
import type { Store } from '../types';
import { buildPointsCsv, downloadText, type CsvScope } from '../lib/csv';

export function CsvModal({ store, onClose, onDone }: { store: Store; onClose: () => void; onDone: (n: number) => void }) {
  const [scope, setScope] = useState<CsvScope>('ACCEPTED');
  const { csv, count, preview } = buildPointsCsv(store, scope);
  const pending = Object.values(store.submissions).filter((s) => s.review === 'PENDING').length + store.requests.filter((r) => r.review === 'PENDING').length;

  function download() {
    const date = new Date().toISOString().slice(0, 10);
    downloadText(csv, scope === 'ACCEPTED' ? `prinyatye-tochki-${date}.csv` : `vse-rezultaty-${date}.csv`);
    onDone(count);
  }

  return (
    <div className="sheetBackdrop center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="csv-title" onClick={(e) => e.stopPropagation()}>
        <header className="sheetHead">
          <div>
            <div className="eyebrow">Выгрузка для реестра</div>
            <h2 id="csv-title">Экспорт в CSV</h2>
            <p>Файл открывается в Excel без «кракозябр»: UTF-8 с BOM, разделитель «;».</p>
          </div>
          <button className="iconBtn closeBtn" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </header>
        <div className="scopePick">
          <button className={scope === 'ACCEPTED' ? 'active' : ''} onClick={() => setScope('ACCEPTED')}>
            <b>Принятые точки</b>
            <small>только то, что оператор внёс в реестр</small>
          </button>
          <button className={scope === 'ALL' ? 'active' : ''} onClick={() => setScope('ALL')}>
            <b>Все результаты</b>
            <small>включая проблемы, возвраты и новые площадки</small>
          </button>
        </div>
        <div className="csvStats">
          <span>
            <b>{count}</b> строк в файле
          </span>
          <span>
            <b>{pending}</b> ждут оператора
          </span>
        </div>
        <div className="csvPreview">
          <table>
            <tbody>
              {preview.map((row, i) => (
                <tr key={i}>
                  {row.slice(0, 8).map((c, j) => (i === 0 ? <th key={j}>{String(c ?? '')}</th> : <td key={j}>{String(c ?? '')}</td>))}
                  <td className="more">…</td>
                </tr>
              ))}
            </tbody>
          </table>
          {count === 0 && <div className="empty">Пока нечего выгружать{scope === 'ACCEPTED' ? ' — оператор ещё не принял ни одной точки' : ''}.</div>}
        </div>
        <footer className="actionBar">
          <button className="btn ghost" onClick={onClose}>
            Отмена
          </button>
          <button className="btn primary" disabled={!count} onClick={download}>
            Скачать CSV ↓
          </button>
        </footer>
      </section>
    </div>
  );
}
