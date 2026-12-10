import { connection, NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { isAdmin } from "@/lib/admin";
import { fromKstDateKey, kstDateKey } from "@/lib/date";
import { readEnv } from "@/lib/env";
import { cleanNotice, NOTICE_MAX } from "@/lib/course-notices";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 오늘(한국 날짜) 이 교육에 보낸 공지 수 */
async function todayCount(courseId: string): Promise<number> {
  const since = fromKstDateKey(kstDateKey(new Date())).toISOString();
  const { count, error } = await getServerSupabase()
    .from("course_notices")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId)
    .gte("created_at", since);
  if (error) throw error;
  return count ?? 0;
}

// 관리자 전용: 오늘 보낸 공지 수와 알림을 켠 기기 수
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
  try {
    const { count, error } = await getServerSupabase()
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("course_id", id);
    if (error) throw error;
    return NextResponse.json({ today: await todayCount(id), devices: count ?? 0 });
  } catch (err) {
    console.error("[api/admin/notice GET]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

// 관리자 전용: 이 교육에 알림을 켠 기기 모두에게 공지를 바로 보내고 기록한다.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { message?: unknown } | null;
  const message = cleanNotice(body?.message);
  if (!message) return NextResponse.json({ error: `1~${NOTICE_MAX}자로 써 주세요` }, { status: 400 });

  const pub = readEnv(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const priv = readEnv(process.env.VAPID_PRIVATE_KEY);
  if (!pub || !priv) return NextResponse.json({ error: "알림 키가 없어요" }, { status: 500 });

  try {
    const db = getServerSupabase();
    const { data: course, error: cErr } = await db.from("courses").select("id, title").eq("id", id).maybeSingle();
    if (cErr) throw cErr;
    if (!course) return NextResponse.json({ error: "없는 교육이에요" }, { status: 404 });

    const { data: subs, error: sErr } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("course_id", id);
    if (sErr) throw sErr;

    setVapidDetails(`https://${readEnv(process.env.VERCEL_PROJECT_PRODUCTION_URL) ?? "dsedu.vercel.app"}`, pub, priv);
    const payload = JSON.stringify({ title: `📢 ${course.title}`, body: message, url: "/place/home" });
    let sent = 0;
    const gone: string[] = [];
    await Promise.all(
      (subs ?? []).map(async (s) => {
        try {
          await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
            TTL: 6 * 3600,
            urgency: "high",
          });
          sent++;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
          else console.error("[api/admin/notice] send", status, (err as Error).message);
        }
      }),
    );
    if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);

    const { error: iErr } = await db.from("course_notices").insert({ course_id: id, message, sent });
    if (iErr) throw iErr;
    return NextResponse.json({ ok: true, sent, today: await todayCount(id) });
  } catch (err) {
    console.error("[api/admin/notice POST]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
