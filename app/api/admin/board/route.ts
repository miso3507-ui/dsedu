import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 관리자 전용: 자유 게시판 쪽지·답글 지우기 (?id=…&kind=reply 이면 답글)
export async function DELETE(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "bad" }, { status: 400 });
  try {
    const table = new URL(req.url).searchParams.get("kind") === "reply" ? "board_replies" : "board_posts";
    const { error } = await getServerSupabase().from(table).delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/admin/board DELETE]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
