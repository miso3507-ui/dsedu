import { connection, NextResponse } from "next/server";
import { EMPTY_LIVE } from "@/lib/live";
import { readLive } from "@/lib/live-server";

// 강의 도우미 지금 상태 (누구나). 표가 없거나 오류면 빈 상태
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ view: await readLive() });
  } catch (err) {
    console.error("[api/live]", err);
    return NextResponse.json({ view: EMPTY_LIVE });
  }
}
