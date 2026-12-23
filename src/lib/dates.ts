/**
 * Utilitários de datas (YYYY-MM-DD / YYYY-MM) em timezone local sem drift UTC.
 */

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

export function addMonthsToKey(monthKey: string, offset: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  const d = new Date(y, m + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function clampDayToMonth(monthKey: string, day: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const maxDay = daysInMonth(y, m);
  const clamped = Math.max(1, Math.min(maxDay, Math.floor(day)));
  return `${monthKey}-${String(clamped).padStart(2, "0")}`;
}

export function daysBetweenISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = toISO.slice(0, 10).split("-").map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86_400_000);
}

const MONTH_NAMES_SHORT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const MONTH_NAMES_LONG = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function formatMonthShort(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const idx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_NAMES_SHORT[idx]}/${yStr.slice(2)}`;
}

export function formatMonthLong(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const idx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_NAMES_LONG[idx]} de ${yStr}`;
}

export function formatDateBR(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
