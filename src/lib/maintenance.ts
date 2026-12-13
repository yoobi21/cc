// Maintenance forecast: how long each component still lasts, based on its health and typical service intervals.

// Service interval of each component. `idx` is its position in the vehicle's health array `h`.
const ITEMS = [
  {key: 'oil', idx: 4, intervalKm: 10000},
  {key: 'brake', idx: 3, intervalKm: 50000},
  {key: 'tire', idx: 2, intervalKm: 40000},
  {key: 'bat', idx: 0, intervalKm: 70000},
  {key: 'cool', idx: 1, intervalKm: 60000},
];

// Assumed average distance driven per day, used to turn remaining km into a calendar date.
export const DAILY_KM = 45;

export const fmtDate = (d: Date) =>
  d.toLocaleDateString(i18n.lang === 'id' ? 'id-ID' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

export type Forecast = ReturnType<typeof forecast>[number];

// Returns every component with remaining km/days and a due date, soonest first.
export function forecast(v: any) {
  return ITEMS.map((item) => {
    const health: number = v.h[item.idx];
    const remainingKm = Math.round((item.intervalKm * health) / 100);
    const days = Math.round(remainingKm / DAILY_KM);
    return {
      ...item,
      health,
      remainingKm,
      days,
      due: new Date(Date.now() + days * 864e5),
      tone: health >= 70 ? 'ok' : health >= 40 ? 'wn' : 'cr',
    };
  }).sort((a, b) => a.days - b.days);
}
import {i18n} from './i18n';
