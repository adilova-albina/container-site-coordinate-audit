import type { Check } from '../lib/rules';

const ICON = { ok: '✓', warn: '!', fail: '✕', idle: '·' } as const;

export function Checklist({ checks, title = 'Проверка перед отправкой' }: { checks: Check[]; title?: string }) {
  return (
    <div className="checklist">
      <div className="checklistTitle">{title}</div>
      {checks.map((c) => (
        <div key={c.id} className={`check check-${c.level}`}>
          <span className="checkIcon">{ICON[c.level]}</span>
          <span>
            <b>{c.title}</b>
            <small>{c.detail}</small>
          </span>
        </div>
      ))}
    </div>
  );
}
