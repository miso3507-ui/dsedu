import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { ARCHIVE_MAX, type LiveQuestion } from "@/lib/live";
import { getServerSupabase } from "@/lib/supabase/server";

// 관리자 전용: 보관함. 직원 화면에서 내린 질문을 최근 것부터 보여 준다
export async function GET() {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  try {
    const { data, error, count } = await getServerSupabase()
      .from("live_questions")
      .select("id, text, nickname, hidden, created_at, answer", { count: "exact" })
      .eq("hidden", true)
      .order("created_at", { ascending: false })
      .limit(ARCHIVE_MAX);
    if (error) throw error;
    return NextResponse.json({ questions: (data ?? []) as LiveQuestion[], total: count ?? data?.length ?? 0 });
  } catch (err) {
    console.error("[api/admin/questions GET]", err);
    return NextResponse.json({ error: "보관한 질문을 불러오지 못했어요" }, { status: 500 });
  }
}

// 관리자 전용: 보관한 질문 하나를 DB에서 완전히 지운다. 직원에게 보이는 질문은 먼저 보관함으로 옮겨야 지울 수 있다
export async function DELETE(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: "질문을 골라 주세요" }, { status: 400 });
  try {
    const { error } = await getServerSupabase().from("live_questions").delete().eq("id", id).eq("hidden", true);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/admin/questions DELETE]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
