import { connection, NextResponse } from "next/server";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { isAdmin } from "@/lib/admin";
import { readEnv } from "@/lib/env";

// 관리자 전용: 지금 이 기기로 테스트 알림을 한 번 보낸다. 알림 주소는 저장하지 않는다.
export async function POST(req: Request) {
  await connection();
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { subscription?: unknown } | null;
  const sub = body?.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  if (
    !sub ||
    typeof sub.endpoint !== "string" ||
    !sub.endpoint.startsWith("https://") ||
    typeof sub.keys?.p256dh !== "string" ||
    typeof sub.keys?.auth !== "string"
  ) {
    return NextResponse.json({ error: "알림 주소가 이상해요" }, { status: 400 });
  }
  const pub = readEnv(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const priv = readEnv(process.env.VAPID_PRIVATE_KEY);
  if (!pub || !priv) {
    const missing = [!pub && "NEXT_PUBLIC_VAPID_PUBLIC_KEY", !priv && "VAPID_PRIVATE_KEY"].filter(Boolean).join(", ");
    return NextResponse.json({ error: `Vercel에 ${missing} 값이 없어요 (Redeploy 했는지도 확인)` }, { status: 500 });
  }
  try {
    setVapidDetails(
      `https://${readEnv(process.env.VERCEL_PROJECT_PRODUCTION_URL) ?? "dsedu.vercel.app"}`,
      pub,
      priv,
    );
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
      JSON.stringify({
        title: "테스트 알림이에요",
        body: "대신동 알림이 이렇게 와요. 교육 알림은 오전 9시에 와요.",
        url: "/place/home",
      }),
      { TTL: 600 },
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/admin/test-push]", err);
    const status = err instanceof WebPushError ? err.statusCode : 0;
    // 403: 비밀 키와 공개 키 짝이 안 맞음 / 404·410: 주소가 없어짐
    const error =
      status === 403
        ? "Vercel의 VAPID_PRIVATE_KEY가 새 공개 키와 짝이 아니에요. .env.local의 값으로 다시 넣고 Redeploy 해 주세요"
        : status === 404 || status === 410
          ? "알림 주소가 없어졌어요. 다시 눌러 주세요"
          : status
            ? `보내지 못했어요 (알림 서버 응답 ${status}). 비밀 키가 새 공개 키와 짝인지 확인해 주세요`
            : /private key/i.test(String(err))
              ? "Vercel의 VAPID_PRIVATE_KEY 형식이 이상해요. 값만(= 뒤만) 빈칸 없이 다시 넣고 Redeploy 해 주세요"
              : /public key/i.test(String(err))
                ? "Vercel의 NEXT_PUBLIC_VAPID_PUBLIC_KEY 형식이 이상해요. 다시 넣고 Redeploy 해 주세요"
                : "보내지 못했어요. 잠시 뒤 다시 눌러 주세요";
    return NextResponse.json({ error }, { status: 500 });
  }
}
