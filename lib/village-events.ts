import type { VillageEvent } from "@/components/village/createGame";
import type { PublicCourse } from "@/lib/courses";
import { kstDateKey } from "@/lib/date";

/** 오늘(한국 날짜)이 시작일~종료일 안에 드는 교육 → 마을 현수막 */
export function todayEvents(courses: PublicCourse[], now: Date = new Date()): VillageEvent[] {
  const today = kstDateKey(now);
  return courses
    .filter((c) => kstDateKey(new Date(c.starts_at)) <= today && today <= kstDateKey(new Date(c.ends_at)))
    .map((c) => ({ building: c.building, title: c.title, floor: c.floor }));
}
