import { connection, NextResponse } from "next/server";
import { cleanNickname } from "@/lib/cat";
import { cleanText, isVoter, QUESTION_GAP_MS, QUESTION_MAX } from "@/lib/live";
import { getServerSupabase } from "@/lib/supabase/server";

// 질문 보내기: { text, nickname(꼭), voter }. 질문 받는 중일 때만, 한 기기 15초에 한 번
export async function POST(req: Request) {
  await connection();
  const body = (await req.json().catch(() => null)) as { text?: unknown; nickname?: unknown; voter?: unknown } | null;
  const text = cleanText(body?.text, QUESTION_MAX);
  if (!text) return NextResponse.json({ error: `질문을 ${QUESTION_MAX}자 안으로 적어 주세요` }, { status: 400 });
  if (!isVoter(body?.voter)) return NextResponse.json({ error: "bad" }, { status: 400 });
  const nickname = cleanNickname(body?.nickname);
  if (!nickname) return NextResponse.json({ error: "별명이 없어요. 처음 화면에서 별명을 정해 주세요" }, { status: 400 });
  try {
    const sb = getServerSupabase();
    const { data: st } = await sb.from("live_state").select("q_open").eq("id", 1).maybeSingle();
    if (!st?.q_open) return NextResponse.json({ error: "지금은 질문을 받지 않아요" }, { status: 409 });
    const since = new Date(Date.now() - QUESTION_GAP_MS).toISOString();
    const { count } = await sb
      .from("live_questions")
      .select("id", { count: "exact", head: true })
      .eq("voter", body!.voter as string)
      .gte("created_at", since);
    if ((count ?? 0) > 0) return NextResponse.json({ error: "조금 뒤에 다시 보내 주세요" }, { status: 429 });
    const { error } = await sb.from("live_questions").insert({ text, nickname, voter: body!.voter });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/live/question]", err);
    return NextResponse.json({ error: "보내지 못했어요. 잠시 뒤 다시 해 주세요" }, { status: 500 });
  }
}
