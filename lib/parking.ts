import type { PublicCourse } from "@/lib/courses";
import { formatMonthDay } from "@/lib/date";

/** 연수원 숙소·주차 신청 앱 (담당자가 따로 만든 앱. 대신동은 링크만 건다) */
export const PARKING_URL = "https://tinyurl.com/edu-daishin";

/** 회사 교보 전자도서관 (본사 5층 라이브러리에서 바로가기) */
/** 사이버 연수원 (온라인 강의). My홈 책상 위 노트북에서 연다 */
export const CYBER_URL = "https://learning.daishin.com";

export const ELIBRARY_URL = "https://daishin.dkyobobook.co.kr/main.ink";

const naverMap = (q: string) => `https://map.naver.com/p/search/${encodeURIComponent(q)}`;

/** 오시는 길 (마을 건물 입구 표지판). parking: 주차·숙소 신청 안내를 붙일지 */
export const PLACE_INFO = {
  hq: { title: "본사 오시는 길", name: "대신파이낸스센터", mapUrl: naverMap("대신파이낸스센터"), parking: false },
  training: { title: "연수원 오시는 길", name: "대신위례센터 1동", mapUrl: naverMap("대신위례센터"), parking: true },
} as const;
export type SignPlace = keyof typeof PLACE_INFO;

/** 주차 안내를 붙일 교육: 연수원 교육 */
export function needsParking(course: Pick<PublicCourse, "building">): boolean {
  return course.building === "training";
}

/** 주차 신청 마감일 (교육 하루 전, 한국 날짜) 예: 12월 17일 */
export function parkingDeadline(course: Pick<PublicCourse, "starts_at">): string {
  return formatMonthDay(new Date(new Date(course.starts_at).getTime() - 24 * 60 * 60_000));
}
