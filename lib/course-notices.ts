// 담당자 공지: 교육 참여자에게 급히 보내는 한 줄

export const NOTICE_MAX = 60;

/** 화면에 보이는 가장 최근 공지 */
export type CourseNotice = { message: string; at: string };

/** 앞뒤 공백·줄바꿈을 정리한다. 비었거나 너무 길면 null */
export function cleanNotice(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.replace(/\s+/g, " ").trim();
  if (!text || [...text].length > NOTICE_MAX) return null;
  return text;
}
