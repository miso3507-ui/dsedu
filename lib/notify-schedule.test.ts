import { test } from "node:test";
import assert from "node:assert/strict";
import { nextNotice, noticesDueOn, noticesFor } from "./notify-schedule.ts";

const kst = (s: string) => new Date(`${s}+09:00`);
const brief = (course: Parameters<typeof noticesFor>[0]) =>
  noticesFor(course).map((n) => `${n.kind}@${n.sendAt.toISOString()}`);

// 첫 교육 (실제 데이터): 2027-01-19 13:00 시작, 사전 과제 마감 2027-01-15
const firstCourse = { starts_at: "2027-01-19T04:00:00+00:00", pretask_due: "2027-01-15" };

test("사전 과제가 있으면: 과제 마감일 09:00, 시작 하루 전 09:00 (일주일 전은 없음)", () => {
  assert.deepEqual(brief(firstCourse), [
    `pretask_due@${kst("2027-01-15T09:00:00").toISOString()}`,
    `day_before@${kst("2027-01-18T09:00:00").toISOString()}`,
  ]);
});

test("사전 과제가 없으면: 시작 7일 전 09:00, 1일 전 09:00", () => {
  const course = { starts_at: "2027-01-19T04:00:00+00:00", pretask_due: null };
  assert.deepEqual(brief(course), [
    `week_before@${kst("2027-01-12T09:00:00").toISOString()}`,
    `day_before@${kst("2027-01-18T09:00:00").toISOString()}`,
  ]);
});

test("시작 시각이 UTC로는 전날이어도 한국 날짜로 계산한다", () => {
  // 2027-03-02 08:00 KST = 2027-03-01 23:00 UTC
  const course = { starts_at: "2027-03-01T23:00:00Z", pretask_due: null };
  assert.deepEqual(
    noticesFor(course).map((n) => n.date),
    ["2027-02-23", "2027-03-01"],
  );
});

test("월이 바뀌어도 날짜를 바르게 뺀다", () => {
  const course = { starts_at: "2027-03-03T01:00:00Z", pretask_due: null };
  assert.deepEqual(
    noticesFor(course).map((n) => n.date),
    ["2027-02-24", "2027-03-02"],
  );
});

test("과제 마감일이 하루 전과 같으면 알림은 하나만", () => {
  const course = { starts_at: "2027-01-19T04:00:00Z", pretask_due: "2027-01-18" };
  assert.deepEqual(
    noticesFor(course).map((n) => n.kind),
    ["day_before"],
  );
});

test("오늘 보낼 알림: 한국 날짜가 같은 것만", () => {
  // 2027-01-15 00:00 UTC = 09:00 KST (Vercel Cron 시각)
  assert.deepEqual(
    noticesDueOn(firstCourse, new Date("2027-01-15T00:00:00Z")).map((n) => n.kind),
    ["pretask_due"],
  );
  // 2027-01-14 23:59 UTC = 2027-01-15 08:59 KST 에도 한국 날짜는 15일
  assert.deepEqual(
    noticesDueOn(firstCourse, new Date("2027-01-14T23:59:00Z")).map((n) => n.kind),
    ["pretask_due"],
  );
  assert.deepEqual(noticesDueOn(firstCourse, new Date("2027-01-16T00:00:00Z")), []);
  assert.deepEqual(
    noticesDueOn(firstCourse, new Date("2027-01-18T00:30:00Z")).map((n) => n.kind),
    ["day_before"],
  );
});

test("다음 알림: 참여한 시각 이후의 첫 알림", () => {
  assert.equal(nextNotice(firstCourse, kst("2026-12-09T15:00:00"))?.kind, "pretask_due");
  // 마감일 09:00 전에 참여하면 그날 알림
  assert.equal(nextNotice(firstCourse, kst("2027-01-15T08:59:00"))?.kind, "pretask_due");
  // 마감일 09:00이 지난 뒤 참여하면 하루 전 알림
  assert.equal(nextNotice(firstCourse, kst("2027-01-15T09:01:00"))?.kind, "day_before");
  // 하루 전 09:00도 지나면 남은 알림 없음
  assert.equal(nextNotice(firstCourse, kst("2027-01-18T10:00:00")), null);
});
