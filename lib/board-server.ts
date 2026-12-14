// 자유 게시판 서버 전용 도우미

// 너무 빨리 연달아 쓰지 못하게 (서버 한 대 안에서만 지키는 느슨한 제한)
const last = new Map<string, number>();
const GAP_MS = { post: 10000, reply: 4000, water: 3000 } as const;

export function tooSoon(req: Request, kind: keyof typeof GAP_MS): boolean {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  const key = `${kind}:${ip}`;
  const now = Date.now();
  if (now - (last.get(key) ?? 0) < GAP_MS[kind]) return true;
  if (last.size > 4000) last.clear();
  last.set(key, now);
  return false;
}
