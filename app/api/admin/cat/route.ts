import { connection, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { CAT_PLACES, cleanHint, isCatPlace, randomCatSpot, type CatGame } from "@/lib/cat";
import { broadcastCatGame, CAT_COLUMNS, readCatGame } from "@/lib/cat-server";
import { getServerSupabase } from "@/lib/supabase/server";

// 관리자 전용: 지금 놀이 보기
export async function GET() {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  try {
    return NextResponse.json({ game: await readCatGame() });
  } catch (err) {
    console.error("[api/admin/cat GET]", err);
    return NextResponse.json({ error: "고양이 표를 못 읽었어요. DB에 0006 표를 넣었는지 확인해 주세요" }, { status: 500 });
  }
}

// 관리자 전용: { action: "start", place, hint } 시작 / { action: "stop" } 끝내기
export async function POST(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { action?: unknown; place?: unknown; hint?: unknown } | null;
  const db = getServerSupabase().from("cat_game");
  try {
    if (body?.action === "stop") {
      const { data, error } = await db.update({ status: "stopped" }).eq("id", 1).select(CAT_COLUMNS).maybeSingle();
      if (error) throw error;
      await broadcastCatGame(null);
      return NextResponse.json({ game: data });
    }
    if (body?.action !== "start") return NextResponse.json({ error: "bad" }, { status: 400 });
    const hint = cleanHint(body.hint);
    if (hint === false) return NextResponse.json({ error: "힌트는 30자까지 써 주세요" }, { status: 400 });
    let place = body.place;
    if (place === "any") place = CAT_PLACES[Math.floor(Math.random() * CAT_PLACES.length)].id;
    if (!isCatPlace(place)) return NextResponse.json({ error: "숨길 곳을 골라 주세요" }, { status: 400 });
    const spot = randomCatSpot(place);
    const { data, error } = await db
      .upsert({
        id: 1,
        round: crypto.randomUUID(),
        status: "playing",
        place,
        x: spot.x,
        y: spot.y,
        hint,
        started_at: new Date().toISOString(),
        winner: null,
        found_at: null,
      })
      .select(CAT_COLUMNS)
      .single();
    if (error) throw error;
    await broadcastCatGame(data as CatGame);
    return NextResponse.json({ game: data });
  } catch (err) {
    console.error("[api/admin/cat POST]", err);
    return NextResponse.json({ error: "고양이 표를 못 썼어요. DB에 0006 표를 넣었는지 확인해 주세요" }, { status: 500 });
  }
}
