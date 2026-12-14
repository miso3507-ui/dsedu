import { NextResponse } from "next/server";
import { BOARD_DAYS, boardTextProblem, cleanBoardBody, isBoardTopic, type BoardPost } from "@/lib/board";
import { tooSoon } from "@/lib/board-server";
import { getServerSupabase } from "@/lib/supabase/server";

// 대신동 자유 게시판. 익명이라 쓴 사람은 저장하지 않는다.

type ReplyRow = { id: string; body: string; created_at: string };
type Row = {
  id: string;
  topic: BoardPost["topic"];
  body: string;
  hearts: number;
  created_at: string;
  board_replies?: ReplyRow[] | null;
};
const toPost = (r: Row): BoardPost => ({
  id: r.id,
  topic: r.topic,
  body: r.body,
  hearts: r.hearts,
  createdAt: r.created_at,
  replies: (r.board_replies ?? [])
    .map((x) => ({ id: x.id, body: x.body, createdAt: x.created_at }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
});
const COLS = "id, topic, body, hearts, created_at, board_replies(id, body, created_at)";

export async function GET() {
  try {
    const since = new Date(Date.now() - BOARD_DAYS * 86400000).toISOString();
    const { data, error } = await getServerSupabase()
      .from("board_posts")
      .select(COLS)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return NextResponse.json({ posts: (data as Row[]).map(toPost) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    console.error("[api/board GET]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const b = (await req.json().catch(() => null)) as { topic?: unknown; body?: unknown } | null;
    if (!isBoardTopic(b?.topic)) return NextResponse.json({ error: "주제를 골라 주세요" }, { status: 400 });
    const text = cleanBoardBody(b?.body);
    if (!text) return NextResponse.json({ error: "1~100자로 적어 주세요" }, { status: 400 });
    const problem = boardTextProblem(text);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    if (tooSoon(req, "post")) return NextResponse.json({ error: "조금 뒤에 다시 붙여 주세요" }, { status: 429 });

    const { data, error } = await getServerSupabase()
      .from("board_posts")
      .insert({ topic: b.topic, body: text })
      .select(COLS)
      .single();
    if (error) throw error;
    return NextResponse.json({ post: toPost(data as Row) });
  } catch (err) {
    console.error("[api/board POST]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
