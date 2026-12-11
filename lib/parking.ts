import type { PublicCourse } from "@/lib/courses";
import { formatMonthDay } from "@/lib/date";

/** 연수원 숙소·주차 신청 앱 (담당자가 따로 만든 앱. 대신동은 링크만 건다) */
export const PARKING_URL = "https://tinyurl.com/edu-daishin";

/** 연수원 오시는 길 (마을 연수원 입구 표지판) */
export const TRAINING_PLACE = {
  name: "대신위례센터 1동",
  /** 도로명 주소 (받으면 넣는다) */
  address: "",
  mapUrl: `https://map.naver.com/p/search/${encodeURIComponent("대신위례센터")}`,
};

/** 주차 안내를 붙일 교육: 연수원 교육 */
export function needsParking(course: Pick<PublicCourse, "building">): boolean {
  return course.building === "training";
}

/** 주차 신청 마감일 (교육 하루 전, 한국 날짜) 예: 12월 17일 */
export function parkingDeadline(course: Pick<PublicCourse, "starts_at">): string {
  return formatMonthDay(new Date(new Date(course.starts_at).getTime() - 24 * 60 * 60_000));
}
