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
