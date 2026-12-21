import type { Photo } from '../types';

const MAX_SIDE = 720;
const QUALITY = 0.62;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось прочитать изображение'));
    };
    img.src = url;
  });
}

/** Резкость: дисперсия лапласиана на уменьшенной серой копии. */
function sharpnessOf(source: HTMLCanvasElement) {
  const w = 240;
  const h = Math.max(1, Math.round((source.height / source.width) * w));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
      sum += lap;
      sq += lap * lap;
      n++;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return Math.round(sq / n - mean * mean);
}

/**
 * Сжимает фото до ~50–80 КБ (чтобы поместилось в localStorage),
 * оценивает резкость и впечатывает штамп: номер, время, координаты, точность.
 */
export async function processPhoto(file: File, stamp: string[]): Promise<Photo> {
  if (!file.type.startsWith('image/')) throw new Error('Нужен файл изображения');
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const sharpness = sharpnessOf(canvas);

  const font = Math.max(11, Math.round(w / 46));
  const pad = Math.round(font * 0.7);
  const barH = stamp.length * (font + 4) + pad * 2;
  ctx.fillStyle = 'rgba(6, 24, 20, 0.72)';
  ctx.fillRect(0, h - barH, w, barH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${font}px system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  stamp.forEach((line, i) => ctx.fillText(line, pad, h - barH + pad + i * (font + 4)));

  const now = Date.now();
  return {
    dataUrl: canvas.toDataURL('image/jpeg', QUALITY),
    takenAt: new Date(now).toISOString(),
    sharpness,
    fileAgeMin: file.lastModified ? Math.max(0, Math.round((now - file.lastModified) / 60000)) : null,
  };
}
