import { NextResponse, connection } from "next/server";
import { isAdmin } from "@/lib/admin";
import { toCourseRow } from "@/lib/course-input";
import { getServerSupabase } from "@/lib/supabase/server";

// 관리자 전용. 교육 코드(code)는 쪽지에 적어야 해서 관리자에게만 보여 준다.
const ADMIN_COLUMNS =
  "id, title, code, starts_at, ends_at, building, floor, room, topic, pretask_title, pretask_url, pretask_due, meal";

export async function GET() {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  try {
    const { data, error } = await getServerSupabase()
      .from("courses")
      .select(ADMIN_COLUMNS)
      .order("starts_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ courses: data });
  } catch (err) {
    console.error("[api/admin/courses GET]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const parsed = toCourseRow(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    // 코드는 DB 트리거가 시작일로 만든다
    const { data, error } = await getServerSupabase().from("courses").insert(parsed.row).select(ADMIN_COLUMNS).single();
    if (error) throw error;
    return NextResponse.json({ course: data });
  } catch (err) {
    console.error("[api/admin/courses POST]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
