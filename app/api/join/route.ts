import { NextResponse } from "next/server";
import { verifyCourseCode } from "@/lib/course-code";

// 교육 코드 확인. 맞으면 { ok: true }, 틀리면 400.
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { courseId?: unknown; code?: unknown } | null;
    const ok = await verifyCourseCode(body?.courseId, body?.code);
    if (!ok) return NextResponse.json({ error: "wrong_code" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/join]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
