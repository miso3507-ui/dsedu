// F6 알림 규칙. 알림 날짜 계산은 모두 이 파일에서만 한다. (테스트: notify-schedule.test.ts)
//
// - 사전 과제가 없는 교육: 시작일 7일 전 09:00, 1일 전 09:00
// - 사전 과제가 있는 교육: 과제 마감일 09:00, 시작일 1일 전 09:00 (7일 전 알림은 보내지 않는다)
// - 날짜는 모두 한국 시간(Asia/Seoul) 기준
import { fromKstDateKey, kstDateKey } from "./date.ts";

export const NOTIFY_HOUR_KST = 9;

export type NoticeKind = "week_before" | "pretask_due" | "day_before";

export type ScheduleCourse = {
  starts_at: string;
  pretask_due: string | null;
};

export type Notice = {
  kind: NoticeKind;
  /** 한국 날짜 "YYYY-MM-DD" */
  date: string;
  /** 그날 09:00 KST */
  sendAt: Date;
};

export const NOTICE_LABELS: Record<NoticeKind, string> = {
  week_before: "교육 일주일 전 알림",
  pretask_due: "사전 과제 알림",
  day_before: "교육 하루 전 알림",
};

function addDays(key: string, days: number): string {
  const d = fromKstDateKey(key);
  return kstDateKey(new Date(d.getTime() + days * 86_400_000));
}

function at9(key: string): Date {
  return new Date(fromKstDateKey(key).getTime() + NOTIFY_HOUR_KST * 3_600_000);
}

/** 이 교육의 알림 전체 (날짜 순) */
export function noticesFor(course: ScheduleCourse): Notice[] {
  const startKey = kstDateKey(new Date(course.starts_at));
  const dayBefore = addDays(startKey, -1);
  const list: { kind: NoticeKind; date: string }[] = [{ kind: "day_before", date: dayBefore }];

  if (course.pretask_due) {
    // 과제 마감일이 하루 전과 같으면 하루 전 알림 하나만 보낸다.
    if (course.pretask_due !== dayBefore) list.push({ kind: "pretask_due", date: course.pretask_due });
  } else {
    list.push({ kind: "week_before", date: addDays(startKey, -7) });
  }

  return list
    .map((n) => ({ ...n, sendAt: at9(n.date) }))
    .sort((a, b) => a.sendAt.getTime() - b.sendAt.getTime());
}

/** 오늘(한국 날짜) 보낼 알림 */
export function noticesDueOn(course: ScheduleCourse, now: Date): Notice[] {
  const today = kstDateKey(now);
  return noticesFor(course).filter((n) => n.date === today);
}

/** 지금 이후에 갈 첫 알림. 오늘 09:00이 이미 지났으면 그다음 것 */
export function nextNotice(course: ScheduleCourse, now: Date): Notice | null {
  return noticesFor(course).find((n) => n.sendAt.getTime() > now.getTime()) ?? null;
}
