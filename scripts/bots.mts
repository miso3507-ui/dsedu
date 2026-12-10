// 가짜 직원(봇) 여러 명으로 실제 강의처럼 시험하기.
// 봇들이 마을에 들어와 돌아다니고, 인사·리액션을 하고, OX 문제가 나오면 공터 O·X 쪽으로 걸어가 답하고,
// 질문 받기가 켜지면 몇 명이 질문을 보낸다. 전광판과 관리자 화면으로 지켜보며 진행해 보면 된다.
//
//   node scripts/bots.mts                 봇 30명, 10분 (실제 사이트)
//   node scripts/bots.mts 10 3            봇 10명, 3분
//   node scripts/bots.mts 30 10 local     이 노트북 개발 화면(localhost:3000)에 붙이기
//   node scripts/bots.mts clean           봇이 남긴 OX 표·질문 지우기
//
// 끝나면(시간이 다 되거나 Ctrl+C) 봇은 마을에서 바로 사라진다. 실제 직원 화면에도 보이니 시간을 정해서 쓴다.
// 별명은 "봇01"처럼 붙어서 진짜 직원과 헷갈리지 않는다. 기기 번호는 "bot-"로 시작한다.

import fs from "node:fs";
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { COLS, findPath, isWalkable, PLAYGROUND, ROWS, TILE, type Point } from "../lib/village-map.ts";

const env = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").replace(/^﻿/, "");
const read = (k: string) =>
  env
    .match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]
    ?.trim()
    .replace(/^["']|["']$/g, "") ?? "";
const SUPABASE_URL = read("NEXT_PUBLIC_SUPABASE_URL");
const ANON = read("NEXT_PUBLIC_SUPABASE_ANON_KEY");

const args = process.argv.slice(2);

// ---- 봇이 남긴 기록 지우기
if (args[0] === "clean") {
  const key = read("SUPABASE_SERVICE_ROLE_KEY");
  const h = { apikey: key, Authorization: `Bearer ${key}` };
  const del = (t: string) =>
    fetch(`${SUPABASE_URL}/rest/v1/${t}?voter=like.bot-*`, { method: "DELETE", headers: h }).then((r) => r.status);
  console.log("OX 표", await del("ox_votes"), "질문", await del("live_questions"));
  process.exit(0);
}

const COUNT = Math.min(40, Math.max(1, Number(args[0]) || 30));
const MINUTES = Math.min(60, Math.max(1, Number(args[1]) || 10));
const BASE = args[2] === "local" ? "http://localhost:3000" : "https://dsedu.vercel.app";

const SAYS = ["안녕하세요!", "오 신기해요", "여기 귀엽다", "반가워요~", "점심 뭐 먹지", "화이팅!", "고양이 어디 있지?"];
const REACTS = ["👏", "😂", "💡", "❤️"];
const QUESTIONS = [
  "오늘 자료는 어디서 받을 수 있나요?",
  "쉬는 시간은 몇 분인가요?",
  "실습은 언제 하나요?",
  "다음 교육은 언제예요?",
  "질문 있어요! 연말정산 서류는 언제까지 내나요?",
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const center = (p: Point) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2 });

// OX 자리: 공터 오른쪽 반 O, 왼쪽 반 X (lib/live.ts와 같다)
const MID = Math.floor(PLAYGROUND.x + PLAYGROUND.w / 2);
function oxZone(o: boolean): Point[] {
  const xs = o ? [MID + 1, PLAYGROUND.x + PLAYGROUND.w - 2] : [PLAYGROUND.x + 1, MID - 1];
  const out: Point[] = [];
  for (let x = xs[0]; x <= xs[1]; x++)
    for (let y = PLAYGROUND.y + 2; y <= PLAYGROUND.y + PLAYGROUND.h - 2; y++) if (isWalkable({ x, y })) out.push({ x, y });
  return out;
}

const walkable: Point[] = [];
for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (isWalkable({ x, y })) walkable.push({ x, y });

type LiveView = {
  ox: { round: string; status: "open" | "revealed" } | null;
  qOpen: boolean;
};
let live: LiveView = { ox: null, qOpen: false };
let stopping = false;
let asked = 0;
const ASK_MAX = Math.max(1, Math.round(COUNT / 6));

class Bot {
  id: string;
  voter: string;
  nickname: string;
  avatar = { shirt: Math.floor(Math.random() * 8), hair: Math.floor(Math.random() * 4) };
  tile: Point = pick(walkable);
  ch!: RealtimeChannel;
  online = false;
  voted: string | null = null;
  asked = false;
  busy = false;

  constructor(i: number) {
    const n = String(i + 1).padStart(2, "0");
    this.nickname = `봇${n}`;
    this.id = `bot${n}${Math.random().toString(36).slice(2, 8)}`;
    this.voter = `bot-${n}-${Math.random().toString(36).slice(2, 10)}`;
  }

  state() {
    const c = center(this.tile);
    return { nickname: this.nickname, avatar: this.avatar, x: c.x, y: c.y, pose: "stand", held: null, t: Date.now() };
  }

  async join() {
    const sb = createClient(SUPABASE_URL, ANON, { auth: { persistSession: false } });
    this.ch = sb.channel("dsd:village", { config: { presence: { key: this.id }, broadcast: { self: false } } });
    await new Promise<void>((resolve) => {
      this.ch.subscribe((s) => {
        if (s === "SUBSCRIBED") {
          this.online = true;
          void this.ch.track(this.state());
          resolve();
        }
      });
    });
  }

  send(event: string, payload: Record<string, unknown>) {
    if (this.online) void this.ch.send({ type: "broadcast", event, payload: { id: this.id, ...payload } });
  }

  async walkTo(to: Point) {
    const path = findPath(this.tile, to);
    if (!path) return;
    for (const step of path) {
      if (stopping) return;
      this.tile = step;
      const c = center(step);
      this.send("move", { x: c.x, y: c.y, pose: "stand", held: null, t: Date.now() });
      await sleep(260);
    }
    void this.ch.track(this.state());
  }

  async vote(round: string) {
    // 조금 생각하다가 O나 X로 걸어가서 멈추면 답 (가끔 마음을 바꾼다)
    await sleep(rand(1500, 9000));
    let o = Math.random() < 0.55;
    for (let k = 0; k < (Math.random() < 0.15 ? 2 : 1); k++) {
      if (k === 1) o = !o;
      const zone = oxZone(o);
      await this.walkTo(pick(zone));
      if (live.ox?.round !== round || live.ox.status !== "open") return;
      await fetch(`${BASE}/api/live/ox`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ round, pick: o, voter: this.voter, nickname: this.nickname }),
      }).catch(() => {});
      if (k === 0) await sleep(rand(2000, 5000));
    }
  }

  async tick() {
    if (this.busy || stopping) return;
    this.busy = true;
    try {
      const ox = live.ox;
      if (ox && ox.status === "open" && this.voted !== ox.round) {
        this.voted = ox.round;
        await this.vote(ox.round);
        return;
      }
      if (live.qOpen && !this.asked && asked < ASK_MAX && Math.random() < 0.08) {
        this.asked = true;
        asked += 1;
        await fetch(`${BASE}/api/live/question`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: pick(QUESTIONS), nickname: this.nickname, voter: this.voter }),
        }).catch(() => {});
        return;
      }
      // OX 문제 동안은 자리를 지킨다
      if (ox) return;
      const r = Math.random();
      if (r < 0.12) this.send("react", { emoji: pick(REACTS) });
      else if (r < 0.18) this.send("say", { text: pick(SAYS) });
      else if (r < 0.55) await this.walkTo(pick(walkable));
    } finally {
      this.busy = false;
    }
  }

  async leave() {
    this.send("bye", {});
    await this.ch.untrack().catch(() => {});
    await this.ch.unsubscribe().catch(() => {});
  }
}

// 강의 도우미 상태: 3초마다 읽는다
async function pollLive() {
  while (!stopping) {
    try {
      const j = (await fetch(`${BASE}/api/live`, { cache: "no-store" }).then((r) => r.json())) as { view: LiveView };
      live = j.view;
    } catch {
      // 다음에 다시
    }
    await sleep(3000);
  }
}

console.log(`봇 ${COUNT}명이 ${BASE} 마을에 들어가요 (${MINUTES}분, 멈추려면 Ctrl+C)`);
const bots = Array.from({ length: COUNT }, (_, i) => new Bot(i));
for (const b of bots) {
  await b.join();
  await sleep(150); // 한꺼번에 몰리지 않게
}
console.log("모두 들어왔어요");
void pollLive();

const loops = bots.map(async (b) => {
  while (!stopping) {
    void b.tick();
    await sleep(rand(2500, 6000));
  }
});

async function stop() {
  if (stopping) return;
  stopping = true;
  console.log("봇이 나가요…");
  await Promise.all(bots.map((b) => b.leave()));
  console.log("끝. 봇이 남긴 OX 표·질문을 지우려면: node scripts/bots.mts clean");
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setTimeout(stop, MINUTES * 60_000);
await Promise.all(loops);
