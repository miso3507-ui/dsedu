import { NextResponse } from "next/server";
import { boardTextProblem, cleanBoardBody, REPLY_LIMIT, REPLY_MAX } from "@/lib/board";
import { tooSoon } from "@/lib/board-server";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 쪽지에 답글 달기. 익명이라 쓴 사람은 저장하지 않는다.
export async function POST(req: Request) {
  try {
    const b = (await req.json().catch(() => null)) as { postId?: unknown; body?: unknown } | null;
    const postId = typeof b?.postId === "string" ? b.postId : "";
    if (!UUID.test(postId)) return NextResponse.json({ error: "bad" }, { status: 400 });
    const text = cleanBoardBody(b?.body, REPLY_MAX);
    if (!text) return NextResponse.json({ error: `1~${REPLY_MAX}자로 적어 주세요` }, { status: 400 });
    const problem = boardTextProblem(text);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    if (tooSoon(req, "reply")) return NextResponse.json({ error: "조금 뒤에 다시 달아 주세요" }, { status: 429 });

    const db = getServerSupabase();
    const { count, error: cErr } = await db
      .from("board_replies")
      .select("id", { count: "exact", head: true })
      .eq("post_id", postId);
    if (cErr) throw cErr;
    if ((count ?? 0) >= REPLY_LIMIT) return NextResponse.json({ error: "답글이 꽉 찼어요" }, { status: 400 });

    const { data, error } = await db
      .from("board_replies")
      .insert({ post_id: postId, body: text })
      .select("id, body, created_at")
      .single();
    if (error) {
      // 쪽지가 이미 지워졌을 때
      if (error.code === "23503") return NextResponse.json({ error: "지워진 쪽지예요" }, { status: 404 });
      throw error;
    }
    return NextResponse.json({ reply: { id: data.id, body: data.body, createdAt: data.created_at } });
  } catch (err) {
    console.error("[api/board/reply]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
