// 교육 한 건을 courses 표에 넣는다. 실행: npm run add:course -- supabase/courses/파일.json
// 교육 코드는 DB 트리거가 시작일(한국 날짜) MMDD로 만든다. 같은 제목·시작일이 이미 있으면 나머지 칸을 파일 내용으로 고친다.
// 키 값은 화면에 찍지 않는다. 교육 코드는 담당자 확인용으로만 화면에 보인다(쪽지에 적을 값).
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

const file = process.argv[2];
if (!file) {
  console.error("✗ 넣을 교육 JSON 파일을 적어 주세요. 예: npm run add:course -- supabase/courses/20270129-promotion.json");
  process.exit(1);
}

const course = JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
for (const k of ["title", "starts_at", "ends_at", "building", "room"]) {
  if (!course[k]) {
    console.error(`✗ ${k} 칸이 비어 있어요`);
    process.exit(1);
  }
}
delete course.code; // 코드는 직접 적지 않는다

const env = loadEnvLocal();
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: found, error: e1 } = await db
  .from("courses")
  .select("id, code")
  .eq("title", course.title)
  .eq("starts_at", new Date(course.starts_at).toISOString());
if (e1) {
  console.error(`✗ 표를 읽지 못했어요: ${e1.message}`);
  process.exit(1);
}
if (found.length) {
  const { error: e2 } = await db.from("courses").update(course).eq("id", found[0].id);
  if (e2) {
    console.error(`✗ 고치지 못했어요: ${e2.message}`);
    process.exit(1);
  }
  console.log(`✓ 고쳤어요: ${course.title} (교육 코드 ${found[0].code})`);
  process.exit(0);
}

const { data, error } = await db.from("courses").insert(course).select("id, code").single();
if (error) {
  console.error(`✗ 넣지 못했어요: ${error.message}`);
  process.exit(1);
}
console.log(`✓ 넣었어요: ${course.title}`);
console.log(`  교육 코드 ${data.code} (쪽지와 사전 과제 진단에 같은 코드를 쓰세요)`);
