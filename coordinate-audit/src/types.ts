export type Origin = 'NONE' | 'APPROXIMATE' | 'CONFIRMED';

export interface Platform {
  id: number;
  number: string;
  address: string;
  zone: string;
  company: string;
  containers: number;
  norm: { text: string; count: number; per: string };
  lat: number | null;
  lon: number | null;
  coordinateStatus: Origin;
}

/** Решение оператора по результату выезда. */
export type Review = 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** Замер геопозиции на месте. */
export interface Fix {
  lat: number;
  lon: number;
  accuracy: number;
  measuredAt: string;
}

/** Фото-доказательство: сжато, со штампом времени и координат. */
export interface Photo {
  dataUrl: string;
  takenAt: string;
  /** Оценка резкости (дисперсия лапласиана). Чем больше, тем чётче. */
  sharpness: number;
  /** Сколько минут назад файл был создан (по lastModified). */
  fileAgeMin: number | null;
}

/** Результат выезда по площадке из реестра. */
export interface Submission {
  kind: 'POINT' | 'ISSUE';
  fix?: Fix;
  reason?: string;
  comment: string;
  photo?: Photo;
  submittedAt: string;
  /** Сдвиг новой точки относительно точки реестра, м. */
  shiftM: number | null;
  flags: string[];
  review: Review;
  reviewNote?: string;
  reviewedAt?: string;
  attempts: number;
}

/** Заявка экипажа на новую площадку, которой нет в реестре. */
export interface SiteRequest {
  id: string;
  fix: Fix;
  address: string;
  containers: number;
  company: string;
  comment: string;
  photo: Photo;
  submittedAt: string;
  review: Review;
  reviewNote?: string;
  reviewedAt?: string;
  /** Номер, присвоенный оператором после заведения в CRM. */
  assignedNumber?: string;
}

export interface Store {
  submissions: Record<string, Submission>;
  requests: SiteRequest[];
}

/** Итоговое состояние площадки для экрана. */
export type State =
  | 'SHARED'
  | 'NONE'
  | 'APPROXIMATE'
  | 'REVISIT'
  | 'PENDING'
  | 'ISSUE'
  | 'CONFIRMED'
  | 'EXCLUDED';

export type Role = 'FIELD' | 'OPERATOR';
