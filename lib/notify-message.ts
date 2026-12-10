import { BUILDING_NAMES } from "@/lib/buildings";
import type { PublicCourse } from "@/lib/courses";
import { compactTime, formatCourseWhen } from "@/lib/date";
import type { NoticeKind } from "@/lib/notify-schedule";
import { needsParking } from "@/lib/parking";

export type PushMessage = { title: string; body: string; url: string };

/** 알림에 보여 줄 글. 존댓말 "~해요" 체 */
export function messageFor(course: PublicCourse, kind: NoticeKind): PushMessage {
  const place = `${BUILDING_NAMES[course.building]} ${course.room}`;
  const url = "/place/home";

  if (kind === "pretask_due") {
    return {
      title: "오늘은 사전 과제 마감일이에요",
      body: `'${course.pretask_title ?? "사전 과제"}' 오늘까지 마쳐 주세요. (${course.title})`,
      url,
    };
  }
  if (kind === "day_before") {
    return {
      title: "내일 교육이 있어요",
      // 연수원 교육은 주차 신청 마감이 오늘이라 한 줄 붙인다 (알림 개수는 그대로)
      body:
        `${course.title} · 내일 ${compactTime(new Date(course.starts_at))} · ${place}` +
        (needsParking(course) ? "\n🚗 차를 가져오시면 오늘까지 주차를 신청해 주세요" : ""),
      url,
    };
  }
  return {
    title: "교육이 일주일 남았어요",
    body: `${course.title} · ${formatCourseWhen(course.starts_at, course.ends_at)} · ${place}`,
    url,
  };
}
