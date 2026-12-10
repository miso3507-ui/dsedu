// 화면으로 내려보내는 교육 정보. 교육 코드(code)는 절대 넣지 않는다.
export type PublicCourse = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  building: "hq" | "training";
  floor: number | null;
  room: string;
  topic: string | null;
  pretask_title: string | null;
  pretask_url: string | null;
  pretask_due: string | null;
  meal: string | null;
  /** 가장 최근 담당자 공지 (/api/courses가 붙여 준다) */
  notice?: { message: string; at: string } | null;
};

export const PUBLIC_COURSE_COLUMNS =
  "id, title, starts_at, ends_at, building, floor, room, topic, pretask_title, pretask_url, pretask_due, meal";
