import { connection, NextResponse } from "next/server";
import { BOARD_DAYS } from "@/lib/board";
import { sendNotification, setVapidDetails } from "web-push";
import { readEnv, requireEnv } from "@/lib/env";
import { PUBLIC_COURSE_COLUMNS, type PublicCourse } from "@/lib/courses";
import { fromKstDateKey, kstDateKey } from "@/lib/date";
import { addDaysKey, letterDate } from "@/lib/letters";
import { messageFor } from "@/lib/notify-message";
import { noticesDueOn } from "@/lib/notify-schedule";
import { getServerSupabase } from "@/lib/supabase/server";

const DAY = 86_400_000;

// Vercel Cron이 매일 00:00 UTC(= 09:00 KST)에 부른다. (vercel.json)
// Authorization: Bearer <CRON_SECRET> 이 맞을 때만 동작한다.
// 확인용: ?date=YYYY-MM-DD 를 주면 그 날짜(한국)인 것처럼 계산한다.
export async function GET(req: Request) {
  await connection();

  const secret = readEnv(process.env.CRON_SECRET);
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const dateParam = new URL(req.url).searchParams.get("date");
  const now =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? new Date(fromKstDateKey(dateParam).getTime() + 9 * 3_600_000)
      : new Date();

  try {
    setVapidDetails(
      `https://${readEnv(process.env.VERCEL_PROJECT_PRODUCTION_URL) ?? "dsedu.vercel.app"}`,
      requireEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
      requireEnv("VAPID_PRIVATE_KEY", process.env.VAPID_PRIVATE_KEY),
    );
    const db = getServerSupabase();

    // 교육이 끝나고 7일이 지나면 그 교육의 알림 주소를 지운다.
    const { data: old, error: oldErr } = await db
      .from("courses")
      .select("id")
      .lt("ends_at", new Date(Date.now() - 7 * DAY).toISOString());
    if (oldErr) throw oldErr;
    let cleaned = 0;
    if (old && old.length) {
      const { count, error } = await db
        .from("push_subscriptions")
        .delete({ count: "exact" })
        .in(
          "course_id",
          old.map((c) => c.id),
        );
      if (error) throw error;
      cleaned = count ?? 0;
    }

    const { data: courses, error } = await db
      .from("courses")
      .select(PUBLIC_COURSE_COLUMNS)
      .gte("ends_at", now.toISOString());
    if (error) throw error;

    const report: { course: string; kind: string; sent: number; failed: number; removed: number }[] = [];

    for (const course of (courses ?? []) as PublicCourse[]) {
      for (const notice of noticesDueOn(course, now)) {
        const { data: subs, error: subErr } = await db
          .from("push_subscriptions")
          .select("id, endpoint, p256dh, auth")
          .eq("course_id", course.id);
        if (subErr) throw subErr;

        const payload = JSON.stringify(messageFor(course, notice.kind));
        let sent = 0;
        let failed = 0;
        const gone: string[] = [];

        await Promise.all(
          (subs ?? []).map(async (s) => {
            try {
              await sendNotification(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                payload,
                { TTL: 12 * 3600, urgency: "normal" },
              );
              sent++;
            } catch (err) {
              failed++;
              const status = (err as { statusCode?: number }).statusCode;
              // 더 이상 쓰지 않는 주소는 지운다.
              if (status === 404 || status === 410) gone.push(s.id);
              else console.error("[cron/notify] send", status, (err as Error).message);
            }
          }),
        );

        if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
        report.push({ course: course.title, kind: notice.kind, sent, failed, removed: gone.length });
      }
    }

    const letters = await sendLetters(db, kstDateKey(now));

    // 자유 게시판: 오래된 쪽지는 지운다 (답글도 같이 지워진다)
    const { count: boardCleaned, error: boardErr } = await db
      .from("board_posts")
      .delete({ count: "exact" })
      .lt("created_at", new Date(now.getTime() - BOARD_DAYS * 86400000).toISOString());
    if (boardErr) console.error("[cron/notify] board", boardErr);

    // 모두의 화분: 하루 한 번 확인용 기록은 이틀 지나면 지운다
    const { error: gardenErr } = await db
      .from("garden_waters")
      .delete()
      .lt("day", kstDateKey(new Date(now.getTime() - 2 * 86400000)));
    if (gardenErr) console.error("[cron/notify] garden", gardenErr);

    return NextResponse.json({ ok: true, now: now.toISOString(), cleaned, report, letters, boardCleaned });
  } catch (err) {
    console.error("[cron/notify]", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

/**
 * 우체통 편지: 도착일이 된 편지마다 쓴 기기에 알림을 한 번 보내고 알림 주소를 지운다.
 * 도착하고 90일 지난 편지는 지운다 (열어 본 편지는 기기에 남아 있다).
 */
async function sendLetters(db: ReturnType<typeof getServerSupabase>, today: string) {
  const { count: removed, error: delErr } = await db
    .from("letters")
    .delete({ count: "exact" })
    .lt("deliver_on", addDaysKey(today, -90));
  if (delErr) throw delErr;

  const { data, error } = await db
    .from("letters")
    .select("id, written_on, endpoint, p256dh, auth")
    .lte("deliver_on", today)
    .is("notified_at", null);
  if (error) throw error;

  let sent = 0;
  let failed = 0;
  for (const l of data ?? []) {
    if (l.endpoint && l.p256dh && l.auth) {
      try {
        await sendNotification(
          { endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } },
          JSON.stringify({
            title: "대신동 우체통",
            body: `📮 ${letterDate(l.written_on)}의 내가 보낸 편지가 도착했어요`,
            url: "/village?letter=1",
          }),
          { TTL: 12 * 3600, urgency: "normal" },
        );
        sent++;
      } catch (err) {
        failed++;
        console.error("[cron/notify] letter", (err as { statusCode?: number }).statusCode, (err as Error).message);
      }
    }
    const { error: upErr } = await db
      .from("letters")
      .update({ notified_at: new Date().toISOString(), endpoint: null, p256dh: null, auth: null })
      .eq("id", l.id);
    if (upErr) throw upErr;
  }
  return { due: data?.length ?? 0, sent, failed, removed: removed ?? 0 };
}
