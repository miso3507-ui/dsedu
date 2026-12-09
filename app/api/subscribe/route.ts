import { NextResponse } from "next/server";
import { verifyCourseCode } from "@/lib/course-code";
import { getServerSupabase } from "@/lib/supabase/server";

type Body = {
  courseId?: unknown;
  code?: unknown;
  subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
};

const isText = (v: unknown, max = 2048): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

// 알림 주소 저장. 이름이나 연락처는 받지 않는다. 코드를 다시 확인한 뒤 저장한다.
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as Body | null;
    const sub = body?.subscription;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const auth = sub?.keys?.auth;
    if (!isText(endpoint) || !endpoint.startsWith("https://") || !isText(p256dh, 256) || !isText(auth, 256)) {
      return NextResponse.json({ error: "bad_subscription" }, { status: 400 });
    }

    if (!(await verifyCourseCode(body?.courseId, body?.code))) {
      return NextResponse.json({ error: "wrong_code" }, { status: 400 });
    }

    const { error } = await getServerSupabase()
      .from("push_subscriptions")
      .upsert(
        { course_id: body!.courseId as string, endpoint, p256dh, auth },
        { onConflict: "course_id,endpoint" },
      );
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/subscribe]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
