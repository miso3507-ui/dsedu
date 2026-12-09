import { NextResponse, connection } from "next/server";
import { checkPassword, LOCK_MINUTES, MAX_FAILURES, recentFailures, recordFailure, startSession } from "@/lib/admin";

// 관리자 로그인. 15분 안에 5번 틀리면 잠근다 (누가 틀렸든 모두 잠금: 숫자 4자리를 하나씩 넣어 보는 것을 막는다).
export async function POST(req: Request) {
  await connection();
  try {
    const failures = await recentFailures();
    if (failures >= MAX_FAILURES) {
      return NextResponse.json({ error: "locked", minutes: LOCK_MINUTES }, { status: 429 });
    }
    const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
    if (!checkPassword(body?.password)) {
      await recordFailure();
      return NextResponse.json({ error: "wrong", left: Math.max(0, MAX_FAILURES - failures - 1) }, { status: 401 });
    }
    await startSession();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/admin/login]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
