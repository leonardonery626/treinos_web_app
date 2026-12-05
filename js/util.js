// Utilitários puros: datas (fuso de São Paulo), números, reps e cálculos.

export const TZ = 'America/Sao_Paulo';
const DIA = 864e5;

/** Data de hoje em São Paulo, no formato AAAA-MM-DD. */
export function todayISO(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}

function isoToUTC(iso) {
  return new Date(iso + 'T00:00:00Z');
}

export function addDays(iso, n) {
  const d = isoToUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(a, b) {
  return Math.round((isoToUTC(b) - isoToUTC(a)) / DIA);
}

/** Segunda-feira da semana da data (semanas começam na segunda). */
export function weekStart(iso) {
  const dow = (isoToUTC(iso).getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

/** "05/12/26" */
export function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y.slice(2)}`;
}

/** "05/12" */
export function fmtDay(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** "sex., 05/12" */
export function fmtWeekday(iso) {
  const wd = isoToUTC(iso).toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' });
  return `${wd} ${fmtDay(iso)}`;
}

export function fmtNum(n, digits = 1) {
  if (n == null || isNaN(n)) return '';
  return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: digits });
}

export function fmtKg(n) {
  return n == null ? '—' : `${fmtNum(n, 2)} kg`;
}

/** "80 kg × 10, 8" / "× 12, 10" (sem carga) */
export function fmtSet(carga, reps) {
  const r = reps ? ` × ${reps}` : '';
  if (carga == null) return reps ? `peso corporal${r}` : '—';
  return `${fmtNum(carga, 2)} kg${r}`;
}

/** Carga digitada ("80", "72,5") → número; '' → null; inválida → NaN. */
export function parseCarga(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  return isNaN(n) || n < 0 ? NaN : n;
}

/** Reps digitadas ("10, 8", "10 8", "10.8") → [10, 8]; '' → []; inválidas → null. */
export function parseReps(v) {
  const s = String(v ?? '').trim();
  if (!s) return [];
  const parts = s.split(/[\s,;/.]+/).filter(Boolean);
  if (!parts.every(p => /^\d+$/.test(p))) return null;
  return parts.map(Number);
}

/** 1RM estimado (Epley) usando a série com mais reps. */
export function epley(carga, reps) {
  if (carga == null) return null;
  const r = reps.length ? Math.max(...reps) : 0;
  return carga * (1 + r / 30);
}

export function volume(carga, reps) {
  if (carga == null) return 0;
  return carga * reps.reduce((a, b) => a + b, 0);
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
