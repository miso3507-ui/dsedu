// Supabase 연결과 (1)단계 표를 확인한다. 실행: npm run check:db
// 키 값은 화면에 찍지 않는다.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8").replace(/^﻿/, "");
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return env;
}

const env = loadEnvLocal();
const missing = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"].filter(
  (k) => !env[k],
);
if (missing.length) {
  console.error(`✗ .env.local에 값이 비어 있어요: ${missing.join(", ")}`);
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const server = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts);
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opts);

let failed = false;
const ok = (msg) => console.log(`✓ ${msg}`);
const fail = (msg) => {
  failed = true;
  console.error(`✗ ${msg}`);
};

// 1. 서버 키로 교육 읽기 + 코드 자동 생성 확인
const { data: courses, error: e1 } = await server
  .from("courses")
  .select("title, code, starts_at, building, floor, room, meal")
  .order("starts_at");
if (e1) fail(`서버 키로 courses를 못 읽었어요: ${e1.message} (0002_v1_1.sql을 실행했는지 확인해 주세요)`);
else {
  ok(`courses ${courses.length}건`);
  const first = courses.find((c) => c.title === "신임 임원 교육");
  if (!first) fail("첫 교육(신임 임원 교육)이 없어요. SQL을 실행했는지 확인해 주세요.");
  else {
    if (first.code !== "0119") fail(`첫 교육 코드가 0119가 아니에요: ${first.code}`);
    else ok("첫 교육 코드 0119 (MMDD) 확인");
    if (first.floor !== 3) fail(`첫 교육 층이 3이 아니에요: ${first.floor}`);
    else ok("첫 교육 층 3 확인");
    if (!first.meal) fail("첫 교육 식사(meal)가 비어 있어요");
    else ok(`첫 교육 식사: ${first.meal}`);
  }
}

// 2. push_subscriptions 표 확인
const { error: e2 } = await server.from("push_subscriptions").select("id", { head: true, count: "exact" });
if (e2) fail(`push_subscriptions 표를 못 읽었어요: ${e2.message}`);
else ok("push_subscriptions 표 확인");

// 3. anon 키는 교육은 읽되 code는 못 읽어야 한다
const { error: e3 } = await anon.from("courses").select("title, starts_at, floor, meal");
if (e3) fail(`anon 키로 교육 목록을 못 읽었어요: ${e3.message}`);
else ok("anon 키로 교육 목록 읽기 가능");

const { data: leaked, error: e4 } = await anon.from("courses").select("code");
if (e4) ok("anon 키로 code 칸은 막혀 있어요");
else fail(`anon 키로 code 칸이 보여요! (${leaked?.length ?? 0}건)`);

// 4. anon 키는 알림 주소 표를 못 읽어야 한다
const { error: e5 } = await anon.from("push_subscriptions").select("id");
if (e5) ok("anon 키로 push_subscriptions는 막혀 있어요");
else fail("anon 키로 push_subscriptions를 읽을 수 있어요!");

process.exit(failed ? 1 : 0);
