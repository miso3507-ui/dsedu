// 미래의 나에게 편지: 화면과 서버가 같이 쓰는 규칙
export const LETTER_MAX = 500;

/** 도착까지 며칠 뒤 */
export const LETTER_CHOICES = [
  { days: 30, label: "1달 뒤" },
  { days: 182, label: "6개월 뒤" },
  { days: 365, label: "1년 뒤" },
] as const;

export function isLetterDays(v: unknown): v is number {
  return LETTER_CHOICES.some((c) => c.days === v);
}

/** 날짜 지정: 내일부터 2년 뒤까지 */
export const LETTER_MAX_DAYS = 730;

/** 날짜 지정으로 고른 날("YYYY-MM-DD")이 받을 수 있는 날인지 (today: 오늘 한국 날짜 키) */
export function isLetterDate(v: unknown, today: string): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) return false;
  const n = daysBetween(today, v);
  return n >= 1 && n <= LETTER_MAX_DAYS;
}

/** "2026-12-16" → "2026년 12월 16일" */
export function letterDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 한국 날짜 키 두 개 사이 날 수 (to - from) */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 날짜 키에 며칠 더하기 */
export function addDaysKey(key: string, days: number): string {
  const d = new Date(Date.parse(`${key}T00:00:00Z`) + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}
