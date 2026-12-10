import { connection, NextResponse } from "next/server";
import { visibleGame } from "@/lib/cat";
import { readCatGame } from "@/lib/cat-server";

// 지금 고양이 찾기 놀이 (화면에 띄울 것만). 표가 아직 없으면(0006 전) 놀이 없음으로 답한다.
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ game: visibleGame(await readCatGame()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/cat]", (err as Error).message);
    return NextResponse.json({ game: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
