import { connection, NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { PUBLIC_COURSE_COLUMNS, type PublicCourse } from "@/lib/courses";

/** 교육마다 가장 최근 담당자 공지를 붙인다. 표가 아직 없으면(0005 전) 그냥 넘어간다 */
async function attachNotices(courses: PublicCourse[]) {
  if (!courses.length) return;
  const { data, error } = await getServerSupabase()
    .from("course_notices")
    .select("course_id, message, created_at")
    .in(
      "course_id",
      courses.map((c) => c.id),
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    console.error("[api/courses] notices", error.message);
    return;
  }
  for (const c of courses) {
    const n = data?.find((r) => r.course_id === c.id);
    c.notice = n ? { message: n.message, at: n.created_at } : null;
  }
}

// 끝나지 않은 교육 목록. 교육 코드는 내려보내지 않는다.
export async function GET() {
  await connection();
  try {
    const { data, error } = await getServerSupabase()
      .from("courses")
      .select(PUBLIC_COURSE_COLUMNS)
      .gte("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true });
    if (error) throw error;
    const courses = (data ?? []) as PublicCourse[];
    await attachNotices(courses);
    return NextResponse.json({ courses });
  } catch (err) {
    console.error("[api/courses]", err);
    return NextResponse.json({ error: "교육을 불러오지 못했어요" }, { status: 500 });
  }
}
