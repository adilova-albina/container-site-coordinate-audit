import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { Fix } from '../types';
import { CITY_CENTER } from '../lib/data';

export interface MapPoint {
  key: string;
  lat: number;
  lon: number;
  color: string;
  label: string;
  title: string;
  ring?: boolean;
  dim?: boolean;
}

interface Props {
  points: MapPoint[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  fix?: Fix | null;
  /** Старая точка реестра → новая точка, для наглядного сдвига. */
  shift?: { from: [number, number] | null; to: [number, number] } | null;
  focus?: [number, number] | null;
  visible?: boolean;
  /** Сразу приблизиться к focus (оператор), а не показывать весь город. */
  flyOnMount?: boolean;
}

const iconCache = new Map<string, L.DivIcon>();
function pinIcon(color: string, label: string, selected: boolean, ring: boolean, dim: boolean) {
  const key = `${color}|${label}|${selected}|${ring}|${dim}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const size = selected ? 40 : 30;
  const icon = L.divIcon({
    className: 'pinWrap',
    iconSize: [size, size + 8],
    iconAnchor: [size / 2, size + 6],
    tooltipAnchor: [0, -size],
    html: `<div class="pin ${selected ? 'pinSelected' : ''} ${ring ? 'pinRing' : ''} ${dim ? 'pinDim' : ''}" style="--pin:${color};width:${size}px;height:${size}px"><span>${label}</span></div>`,
  });
  iconCache.set(key, icon);
  return icon;
}

function Controller({ focus, visible, points, flyOnMount }: { focus?: [number, number] | null; visible?: boolean; points: MapPoint[]; flyOnMount?: boolean }) {
  const map = useMap();
  /** Скрытая карта (вкладка «Маршрут» на телефоне) имеет нулевой размер: двигать её нельзя. */
  const hidden = () => {
    const s = map.getSize();
    return !s.x || !s.y;
  };
  const pending = useRef<'fit' | [number, number] | null>(null);
  const fitAll = () => {
    if (points.length) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lon] as [number, number])), { padding: [40, 40] });
  };
  useEffect(() => {
    // Только при первом показе: дальше карту двигает выбор площадки.
    if (hidden()) pending.current = 'fit';
    else fitAll();
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  const fLat = focus?.[0];
  const fLon = focus?.[1];
  const initial = useRef<string | null>(flyOnMount ? null : `${fLat},${fLon}`);
  useEffect(() => {
    // Первый показ — обзор всего города; дальше карта летит к выбранной площадке.
    if (initial.current === `${fLat},${fLon}`) return;
    initial.current = null;
    if (fLat === undefined || fLon === undefined) return;
    if (hidden()) pending.current = [fLat, fLon];
    else map.flyTo([fLat, fLon], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [fLat, fLon, map]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(() => {
      map.invalidateSize();
      if (hidden()) return;
      const p = pending.current;
      pending.current = null;
      if (p === 'fit') fitAll();
      else if (p) map.setView(p, Math.max(map.getZoom(), 15));
    }, 60);
    return () => window.clearTimeout(t);
  }, [visible, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function MapView({ points, selectedKey, onSelect, fix, shift, focus, visible = true, flyOnMount = false }: Props) {
  const markers = useMemo(
    () =>
      points.map((p) => (
        <Marker
          key={p.key}
          position={[p.lat, p.lon]}
          icon={pinIcon(p.color, p.label, p.key === selectedKey, Boolean(p.ring), Boolean(p.dim))}
          zIndexOffset={p.key === selectedKey ? 1000 : p.ring ? 200 : 0}
          eventHandlers={{ click: () => onSelect(p.key) }}
        >
          <Tooltip direction="top" opacity={1}>
            {p.title}
          </Tooltip>
        </Marker>
      )),
    [points, selectedKey, onSelect],
  );

  return (
    <MapContainer center={CITY_CENTER} zoom={12} scrollWheelZoom className="leaflet">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <Controller focus={focus} visible={visible} points={points} flyOnMount={flyOnMount} />
      {shift && shift.from && (
        <>
          <Circle center={shift.from} radius={100} pathOptions={{ color: '#0f172a', weight: 1, dashArray: '3 5', fillOpacity: 0.04 }} />
          <Polyline positions={[shift.from, shift.to]} pathOptions={{ color: '#0f172a', weight: 2, dashArray: '6 6', opacity: 0.7 }} />
          <CircleMarker center={shift.from} radius={7} pathOptions={{ color: '#0f172a', weight: 2, fillColor: '#fff', fillOpacity: 1 }}>
            <Tooltip direction="top">Старая точка реестра · радиус зачёта 100 м</Tooltip>
          </CircleMarker>
        </>
      )}
      {markers}
      {shift && (
        <CircleMarker center={shift.to} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#12a150', fillOpacity: 1 }}>
          <Tooltip direction="top">Новая точка с выезда</Tooltip>
        </CircleMarker>
      )}
      {fix && (
        <>
          <Circle center={[fix.lat, fix.lon]} radius={fix.accuracy} pathOptions={{ color: '#0ea5e9', weight: 1, fillColor: '#0ea5e9', fillOpacity: 0.12 }} />
          <CircleMarker center={[fix.lat, fix.lon]} radius={8} className="youAreHere" pathOptions={{ color: '#fff', weight: 3, fillColor: '#0ea5e9', fillOpacity: 1 }}>
            <Tooltip direction="top">Вы здесь · ±{Math.round(fix.accuracy)} м</Tooltip>
          </CircleMarker>
        </>
      )}
    </MapContainer>
  );
}
