import { connection, NextResponse } from "next/server";
import { cleanNickname } from "@/lib/cat";
import { isVoter } from "@/lib/live";
import { publishLive, STATE_COLUMNS } from "@/lib/live-server";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// OX 고르기: { round, pick: true(O)|false(X), voter, nickname }. 정답 공개 전까지만, 다시 고르면 바뀐다
export async function POST(req: Request) {
  await connection();
  const body = (await req.json().catch(() => null)) as {
    round?: unknown;
    pick?: unknown;
    voter?: unknown;
    nickname?: unknown;
  } | null;
  const round = body?.round;
  if (typeof round !== "string" || !UUID.test(round) || typeof body?.pick !== "boolean" || !isVoter(body.voter)) {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  try {
    const sb = getServerSupabase();
    const { data } = await sb.from("live_state").select(STATE_COLUMNS).eq("id", 1).maybeSingle();
    if (!data || data.ox_round !== round || data.ox_status !== "open") {
      return NextResponse.json({ error: "closed" }, { status: 409 });
    }
    const { error } = await sb.from("ox_votes").upsert({
      round,
      voter: body.voter,
      nickname: cleanNickname(body.nickname) || null,
      pick: body.pick,
      created_at: new Date().toISOString(),
    });
    if (error) throw error;
    return NextResponse.json({ view: await publishLive() });
  } catch (err) {
    console.error("[api/live/ox]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
