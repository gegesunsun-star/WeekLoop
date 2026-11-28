// Date utilities on UTC-normalized "YYYY-MM-DD" keys to avoid DST issues (PRD §8.1).

export const DAY = 86400000;

export function pad(n: number | string): string {
  return String(n).padStart(2, '0');
}

export function realTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseKey(key: string): Date {
  const p = String(key).split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
}

export function keyFromUTC(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isKey(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseKey(s).getTime());
}

export function keyAdd(key: string, n: number): string {
  return keyFromUTC(new Date(parseKey(key).getTime() + n * DAY));
}

export function dow(key: string): number {
  return parseKey(key).getUTCDay(); // 0 = Sunday
}

export function weekStartKey(key: string): string {
  return keyAdd(key, -((dow(key) + 6) % 7));
}

export function isoWeekKey(key: string): string {
  const monday = weekStartKey(key);
  const thursday = new Date(parseKey(monday).getTime() + 3 * DAY);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4dow = (jan4.getUTCDay() + 6) % 7;
  const week1 = new Date(jan4.getTime() - jan4dow * DAY);
  const week = Math.round((parseKey(monday).getTime() - week1.getTime()) / (7 * DAY)) + 1;
  return `${isoYear}-W${pad(week)}`;
}

export function parseWeekKey(wk: string): { year: number; week: number } | null {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(String(wk || ''));
  if (!m) return null;
  return { year: Number(m[1]), week: Number(m[2]) };
}

export function weekStartOfKey(wk: string): string {
  const p = parseWeekKey(wk);
  if (!p) return weekStartKey(realTodayKey());
  const jan4 = new Date(Date.UTC(p.year, 0, 4));
  const jan4dow = (jan4.getUTCDay() + 6) % 7;
  const week1 = new Date(jan4.getTime() - jan4dow * DAY);
  return keyFromUTC(new Date(week1.getTime() + (p.week - 1) * 7 * DAY));
}

export function weekKeyAdd(wk: string, n: number): string {
  return isoWeekKey(keyAdd(weekStartOfKey(wk), 7 * n));
}

export function weekDays(wk: string): string[] {
  const s = weekStartOfKey(wk);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) out.push(keyAdd(s, i));
  return out;
}

export function weekNumber(wk: string): number {
  return parseWeekKey(wk)?.week ?? 0;
}

export function weekYear(wk: string): number {
  return parseWeekKey(wk)?.year ?? 0;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function weekdayCN(key: string): string {
  return WEEKDAYS[dow(key)];
}

export function weekdayShort(key: string): string {
  return weekdayCN(key).replace('周', '');
}

export function fmtMD(key: string): string {
  const d = parseKey(key);
  return `${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())}`;
}

export function fmtMDCN(key: string): string {
  const d = parseKey(key);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

export function fmtRange(wk: string): string {
  return `${fmtMD(weekStartOfKey(wk))} – ${fmtMD(keyAdd(weekStartOfKey(wk), 6))}`;
}

export function fmtRangeCN(wk: string): string {
  return `${fmtMDCN(weekStartOfKey(wk))} – ${fmtMDCN(keyAdd(weekStartOfKey(wk), 6))}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / DAY);
}

export function dayOfYear(key: string): number {
  const d = parseKey(key);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - start) / DAY) + 1;
}

export function humanDay(key: string | null, today: string): string {
  if (!key) return '未排期';
  const diff = daysBetween(today, key);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  if (diff < 0) return `逾期 ${-diff} 天`;
  return fmtMD(key);
}

export function greeting(date: Date): string {
  const h = date.getHours();
  if (h >= 5 && h < 12) return '早安';
  if (h >= 12 && h < 18) return '午安';
  if (h >= 18 && h < 23) return '晚上好';
  return '夜深了';
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function uid(prefix = 'id'): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rnd}`;
}

export function textTokens(text: string): string[] {
  return String(text || '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
