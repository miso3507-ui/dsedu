import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { requireEnv } from "@/lib/env";
import { getServerSupabase } from "@/lib/supabase/server";

// 관리자 모드: 비밀번호 확인, 잠금, 로그인 쿠키. 서버에서만 쓴다.

export const ADMIN_COOKIE = "dsd_admin";
const SESSION_HOURS = 8;
export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 15;

function adminPassword(): string {
  return requireEnv("ADMIN_PASSWORD", process.env.ADMIN_PASSWORD);
}

/** 쿠키 서명 키: 관리자 비밀번호와 서버 키에서 만든다 (비밀번호를 바꾸면 기존 로그인이 풀린다) */
function signingKey(): Buffer {
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY);
  return createHash("sha256").update(`dsd-admin:${adminPassword()}:${serviceKey}`).digest();
}

function sign(value: string): string {
  return createHmac("sha256", signingKey()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(input: unknown): boolean {
  return typeof input === "string" && input.length <= 64 && safeEqual(input, adminPassword());
}

/** 최근 15분 동안 틀린 횟수 */
export async function recentFailures(): Promise<number> {
  const since = new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString();
  const { count, error } = await getServerSupabase()
    .from("admin_login_failures")
    .select("id", { count: "exact", head: true })
    .gte("failed_at", since);
  if (error) throw error;
  return count ?? 0;
}

export async function recordFailure() {
  const { error } = await getServerSupabase().from("admin_login_failures").insert({});
  if (error) throw error;
}

export async function startSession() {
  const exp = String(Date.now() + SESSION_HOURS * 3_600_000);
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function endSession() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const raw = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!raw) return false;
  const [exp, mac] = raw.split(".");
  if (!exp || !mac || !safeEqual(mac, sign(exp))) return false;
  return Number(exp) > Date.now();
}
