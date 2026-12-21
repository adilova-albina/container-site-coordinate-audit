import { useCallback, useEffect, useRef, useState } from 'react';
import type { Fix } from '../types';

export type GeoStatus = 'idle' | 'locating' | 'done' | 'error';

const WATCH_MS = 15000;
const GOOD_ENOUGH_M = 8;

/**
 * «Я на месте»: слушаем GPS до 15 секунд и оставляем лучший по точности замер.
 * Телефону обычно нужно несколько секунд, чтобы точность упала с 30–50 м до 5–10 м.
 */
export function useGeo() {
  const [fix, setFix] = useState<Fix | null>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [error, setError] = useState('');
  const watchId = useRef<number | null>(null);
  const timer = useRef<number | null>(null);

  const stop = useCallback((next: GeoStatus = 'done') => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    if (timer.current !== null) window.clearTimeout(timer.current);
    watchId.current = null;
    timer.current = null;
    setStatus((s) => (s === 'locating' ? next : s));
  }, []);

  const reset = useCallback(() => {
    stop('idle');
    setFix(null);
    setError('');
    setStatus('idle');
  }, [stop]);

  const start = useCallback(() => {
    stop('idle');
    setError('');
    setFix(null);
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setError('Браузер не поддерживает геолокацию.');
      return;
    }
    if (!window.isSecureContext) {
      setStatus('error');
      setError('Геопозиция работает только по HTTPS или на localhost. Для телефона запустите «npm run dev:https».');
      return;
    }
    setStatus('locating');
    let got = false;
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        got = true;
        const next: Fix = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          measuredAt: new Date().toISOString(),
        };
        setFix((prev) => (!prev || next.accuracy <= prev.accuracy ? next : prev));
        if (next.accuracy <= GOOD_ENOUGH_M) stop('done');
      },
      (err) => {
        if (got && err.code !== 1) return;
        stop('error');
        setStatus('error');
        setError(
          err.code === 1
            ? 'Доступ к геопозиции запрещён. Разрешите его в настройках сайта (значок слева от адреса). Для демо: Chrome → DevTools → Sensors.'
            : err.code === 3
              ? 'GPS не ответил вовремя. Выйдите на открытое место и повторите.'
              : 'Не удалось определить позицию. Включите GPS или задайте точку в DevTools → Sensors.',
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: WATCH_MS },
    );
    timer.current = window.setTimeout(() => stop('done'), WATCH_MS);
  }, [stop]);

  useEffect(() => () => stop('idle'), [stop]);

  return { fix, status, error, start, stop, reset };
}
