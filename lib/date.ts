// 날짜와 시간은 모두 한국 시간(Asia/Seoul) 기준으로 계산하고 보여 준다.
export const TZ = "Asia/Seoul";

const keyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const fullDateFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
});
const shortDateFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  month: "long",
  day: "numeric",
  weekday: "short",
});
const timeFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** 한국 시간 기준 날짜 키 "YYYY-MM-DD" */
export function kstDateKey(date: Date): string {
  return keyFmt.format(date);
}

/** "YYYY-MM-DD" 날짜(한국 날짜)를 그날 0시(KST)의 Date로 */
export function fromKstDateKey(key: string): Date {
  return new Date(`${key}T00:00:00+09:00`);
}

/** 2027년 1월 19일 (화) 오후 1:00 ~ 오후 5:00 */
export function formatCourseWhen(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const sameDay = kstDateKey(s) === kstDateKey(e);
  if (sameDay) return `${fullDateFmt.format(s)} ${timeFmt.format(s)} ~ ${timeFmt.format(e)}`;
  return `${fullDateFmt.format(s)} ${timeFmt.format(s)} ~ ${fullDateFmt.format(e)} ${timeFmt.format(e)}`;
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
