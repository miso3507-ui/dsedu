import { NextResponse, connection } from "next/server";
import { isAdmin } from "@/lib/admin";
import { toCourseRow } from "@/lib/course-input";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADMIN_COLUMNS =
  "id, title, code, starts_at, ends_at, building, floor, room, topic, pretask_title, pretask_url, pretask_due, meal";

// 관리자 전용: 교육 고치기. 시작일이 바뀌면 DB 트리거가 교육 코드를 새로 만든다.
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
  const parsed = toCourseRow(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const { data, error } = await getServerSupabase()
      .from("courses")
      .update(parsed.row)
      .eq("id", id)
      .select(ADMIN_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
    return NextResponse.json({ course: data });
  } catch (err) {
    console.error("[api/admin/courses PATCH]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

// 관리자 전용: 교육 지우기. 그 교육의 알림 신청과 공지도 DB에서 함께 지워진다 (on delete cascade).
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
  try {
    const { data, error } = await getServerSupabase().from("courses").delete().eq("id", id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/admin/courses DELETE]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
