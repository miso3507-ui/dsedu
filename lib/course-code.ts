import "server-only";
import { timingSafeEqual } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 교육 코드가 맞는지 서버에서만 비교한다. 코드는 응답에 넣지 않는다. */
export async function verifyCourseCode(courseId: unknown, code: unknown): Promise<boolean> {
  if (typeof courseId !== "string" || !UUID.test(courseId)) return false;
  if (typeof code !== "string" || !/^\d{6,8}$/.test(code)) return false;

  const { data, error } = await getServerSupabase()
    .from("courses")
    .select("code")
    .eq("id", courseId)
    .gte("ends_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw error;
  if (!data?.code) return false;

  const a = Buffer.from(String(data.code));
  const b = Buffer.from(code);
  return a.length === b.length && timingSafeEqual(a, b);
}
