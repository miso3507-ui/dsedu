// 날짜와 시간은 모두 한국 시간(Asia/Seoul) 기준으로 계산하고 보여 준다.
export const TZ = "Asia/Seoul";

const keyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hm24Fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const monthDayFmt = new Intl.DateTimeFormat("ko-KR", { timeZone: TZ, month: "long", day: "numeric" });
const shortDateFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  month: "long",
  day: "numeric",
  weekday: "short",
});

/** 한국 시간 기준 날짜 키 "YYYY-MM-DD" */
export function kstDateKey(date: Date): string {
  return keyFmt.format(date);
}

/** "YYYY-MM-DD" 날짜(한국 날짜)를 그날 0시(KST)의 Date로 */
export function fromKstDateKey(key: string): Date {
  return new Date(`${key}T00:00:00+09:00`);
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 27. 1. 19(화) */
function compactDate(d: Date): string {
  const [y, m, day] = kstDateKey(d).split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  return `${String(y).slice(2)}. ${m}. ${day}(${weekday})`;
}

/** 13:00 (24시간) */
export function compactTime(d: Date): string {
  return hm24Fmt.format(d).replace(/^24:/, "00:");
}

/** 27. 1. 19(화) 13:00~17:00 */
export function formatCourseWhen(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  if (kstDateKey(s) === kstDateKey(e)) return `${compactDate(s)} ${compactTime(s)}~${compactTime(e)}`;
  return `${compactDate(s)} ${compactTime(s)}~${compactDate(e)} ${compactTime(e)}`;
}

/** 1월 15일 */
export function formatMonthDay(date: Date): string {
  return monthDayFmt.format(date);
}

/** 1월 19일 (화) */
export function formatShortDate(date: Date): string {
  return shortDateFmt.format(date);
}

/** 한국 날짜 기준 D-day. 시작일이 지났으면 "진행 중" */
export function formatDday(startsAt: string, now: Date = new Date()): string {
  const days = Math.round(
    (fromKstDateKey(kstDateKey(new Date(startsAt))).getTime() - fromKstDateKey(kstDateKey(now)).getTime()) /
      86_400_000,
  );
  if (days > 0) return `D-${days}`;
  if (days === 0) return "D-DAY";
  return "진행 중";
}
