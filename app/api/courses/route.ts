import { connection, NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { PUBLIC_COURSE_COLUMNS, type PublicCourse } from "@/lib/courses";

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
    return NextResponse.json({ courses: (data ?? []) as PublicCourse[] });
  } catch (err) {
    console.error("[api/courses]", err);
    return NextResponse.json({ error: "교육을 불러오지 못했어요" }, { status: 500 });
  }
}
