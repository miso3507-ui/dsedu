import { FLOORS } from "@/lib/buildings";

// 관리자 화면에서 넣는 교육 한 건. 서버에서 확인한 뒤 DB 칸으로 바꾼다.
// 날짜·시각은 한국 시간으로 받는다.
export type CourseInput = {
  title: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  building: "hq" | "training";
  floor: number;
  room: string;
  topic: string;
  pretask_title: string;
  pretask_url: string;
  pretask_due: string; // YYYY-MM-DD 또는 ""
  meal: string;
};

export type CourseRow = {
  title: string;
  starts_at: string;
  ends_at: string;
  building: "hq" | "training";
  floor: number;
  room: string;
  topic: string | null;
  pretask_title: string | null;
  pretask_url: string | null;
  pretask_due: string | null;
  meal: string | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const orNull = (s: string) => (s === "" ? null : s);

/** 틀린 곳이 있으면 화면에 보일 문구를, 맞으면 DB 칸을 돌려준다 */
export function toCourseRow(body: unknown): { ok: true; row: CourseRow } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const title = text(b.title, 60);
  const date = text(b.date, 10);
  const start = text(b.start, 5);
  const end = text(b.end, 5);
  const building = b.building === "hq" || b.building === "training" ? b.building : null;
  const floor = Number(b.floor);
  const room = text(b.room, 40);
  const pretaskUrl = text(b.pretask_url, 500);
  const pretaskDue = text(b.pretask_due, 10);

  if (!title) return { ok: false, error: "교육 이름을 넣어 주세요" };
  if (!DATE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00+09:00`))) return { ok: false, error: "날짜를 골라 주세요" };
  if (!TIME.test(start) || !TIME.test(end)) return { ok: false, error: "시작·끝 시각을 넣어 주세요" };
  if (end <= start) return { ok: false, error: "끝 시각은 시작 시각보다 늦어야 해요" };
  if (!building) return { ok: false, error: "건물을 골라 주세요" };
  if (!FLOORS[building].some((f) => f.floor === floor)) return { ok: false, error: "층을 골라 주세요" };
  if (!room) return { ok: false, error: "장소 이름을 넣어 주세요" };
  if (pretaskUrl && !/^https:\/\/\S+$/.test(pretaskUrl)) return { ok: false, error: "과제 링크는 https://로 시작해야 해요" };
  if (pretaskDue && !DATE.test(pretaskDue)) return { ok: false, error: "과제 마감일을 다시 골라 주세요" };
  if (pretaskDue && pretaskDue > date) return { ok: false, error: "과제 마감일은 교육 날짜보다 앞이어야 해요" };

  return {
    ok: true,
    row: {
      title,
      starts_at: new Date(`${date}T${start}:00+09:00`).toISOString(),
      ends_at: new Date(`${date}T${end}:00+09:00`).toISOString(),
      building,
      floor,
      room,
      topic: orNull(text(b.topic, 100)),
      pretask_title: orNull(text(b.pretask_title, 100)),
      pretask_url: orNull(pretaskUrl),
      pretask_due: orNull(pretaskDue),
      meal: orNull(text(b.meal, 60)),
    },
  };
}
