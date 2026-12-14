"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { Avatar } from "@/lib/storage";

// (3-b) 같은 공간(마을 또는 건물·층) 사람 보기와 인사·채팅.
// Supabase Realtime을 쓰고 DB에는 아무것도 저장하지 않는다.
// - Presence: 누가 이 공간에 있는지(명단). 자주 보내면 Supabase 한도(무료 초당 약 20건)에 걸려
//   사람이 사라졌다 나타나므로 2초에 한 번 이하로만 보낸다.
// - Broadcast "move": 걷는 동안의 위치·자세. 0.25초에 한 번.
// - Broadcast "bye": 공간을 떠날 때 바로 지우라는 신호.
// - Broadcast "say": 말풍선.
// - Broadcast "react": 박수·리액션 이모지 (저장 안 함).
// 받는 쪽은 명단에서 잠깐 빠져도(재연결·한도) 몇 초 동안 그대로 보여 줘서 깜빡이지 않는다.

export type Pose = "stand" | "sit" | "lie" | "swim";
export type HeldShare = { kind: "cup" | "book" | "pizza"; color: string } | null;

/** 남에게 보내는 내 상태. 마을은 x·y가 지도 픽셀, 방은 x·y가 %. t는 보낸 쪽 시각(순서 비교용) */
export type PeerState = {
  nickname: string;
  avatar: Avatar;
  x: number;
  y: number;
  pose: Pose;
  held: HeldShare;
  t?: number;
};

export type Peer = Omit<PeerState, "t"> & { id: string };

export const CHAT_MAX = 40;

/** 회의실·교육장·강당 리액션 */
export const REACTIONS = ["👏", "😂", "💡", "❤️"] as const;
export type Reaction = (typeof REACTIONS)[number];
const isReaction = (v: unknown): v is Reaction => typeof v === "string" && (REACTIONS as readonly string[]).includes(v);
/** 한 사람이 이보다 자주 보내지 않는다 */
const REACT_GAP_MS = 400;
const MOVE_MS = 250;
const TRACK_MS = 2000;
const BUBBLE_MS = 4000;
/** 명단에서 빠진 사람을 이만큼 더 보여 준다 (떠날 때는 bye로 바로 지운다) */
const GRACE_MS = 6000;

function sessionId(): string {
  // 탭마다 다른 값. 사람을 알아보는 값이 아니고 새로고침하면 바뀐다.
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "";

const POSES: Pose[] = ["stand", "sit", "lie", "swim"];

function validState(v: unknown): v is PeerState {
  const s = v as PeerState;
  return (
    !!s &&
    typeof s.nickname === "string" &&
    !!s.avatar &&
    Number.isFinite(s.x) &&
    Number.isFinite(s.y) &&
    POSES.includes(s.pose)
  );
}

/** 이 탭의 presence 이름. 화면을 옮겨도 같은 값이라 다시 붙을 때 같은 사람으로 보인다 (새로고침하면 바뀐다) */
const TAB_ID = typeof window === "undefined" ? "" : sessionId();

type Payload = Record<string, unknown> | undefined;

type Listener = {
  sync: (state: Record<string, PeerState[]>) => void;
  move: (payload: Payload) => void;
  bye: (payload: Payload) => void;
  say: (payload: Payload) => void;
  react?: (payload: Payload) => void;
  status: (online: boolean) => void;
};

type Hub = {
  name: string;
  ch: RealtimeChannel;
  listeners: Set<Listener>;
  online: boolean;
  /** 마지막으로 연결돼 있던 때 (끊긴 채로 오래 있으면 채널을 새로 만든다) */
  lastOnline: number;
  rebuilding: boolean;
  tracked: PeerState | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
};

/** 이만큼 넘게 연결이 안 되면 채널을 버리고 새로 만든다 */
const STUCK_MS = 10000;

/**
 * 공간마다 채널을 하나만 열어 두고 화면들이 거기에 붙었다 뗐다 한다. 채널은 닫지 않는다.
 * supabase-js는 같은 이름 채널을 이름으로만 구분해서, 닫고 다시 열면(화면 이동·두 번 열림)
 * 닫히는 채널이 새 채널까지 지워 조용히 끊기고 서로 움직임이 안 보였다.
 * 화면을 떠나면 untrack하고 bye를 보내 남에게 안 보이게 한다.
 */
const hubs = new Map<string, Hub>();

/**
 * 채널을 만들어 hub에 건다. 서버가 채널을 닫으면(CLOSED) supabase-js는 다시 붙지 않아서
 * 그 탭은 새로고침할 때까지 아무에게도 안 보였다. 그래서 닫히면 옛 채널을 다 치운 뒤 새로 만든다.
 */
function connect(hub: Hub) {
  const ch = getBrowserSupabase().channel(hub.name, {
    config: { presence: { key: TAB_ID }, broadcast: { self: false } },
  });
  hub.ch = ch;
  const each = (fn: (l: Listener) => void) => {
    for (const l of hub.listeners) fn(l);
  };
  ch.on("presence", { event: "sync" }, () => {
    if (hub.ch !== ch) return;
    const state = ch.presenceState<PeerState>();
    each((l) => l.sync(state));
  })
    .on("broadcast", { event: "move" }, ({ payload }) => hub.ch === ch && each((l) => l.move(payload)))
    .on("broadcast", { event: "bye" }, ({ payload }) => hub.ch === ch && each((l) => l.bye(payload)))
    .on("broadcast", { event: "say" }, ({ payload }) => hub.ch === ch && each((l) => l.say(payload)))
    .on("broadcast", { event: "react" }, ({ payload }) => hub.ch === ch && each((l) => l.react?.(payload)))
    .subscribe((status) => {
      if (hub.ch !== ch) return;
      if (status === "SUBSCRIBED") {
        hub.online = true;
        hub.lastOnline = Date.now();
        // 다시 연결되면 내 자리를 다시 알린다
        if (hub.tracked) void ch.track(hub.tracked);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (hub.online) hub.lastOnline = Date.now();
        hub.online = false;
        if (status === "CLOSED") void rebuild(hub);
      } else return;
      each((l) => l.status(hub.online));
    });
}

/** 옛 채널을 완전히 치운 뒤 같은 이름으로 새로 만든다 (같은 이름 채널이 겹치면 서로 지운다) */
async function rebuild(hub: Hub) {
  if (hub.rebuilding) return;
  hub.rebuilding = true;
  const old = hub.ch;
  hub.online = false;
  try {
    await getBrowserSupabase().removeChannel(old);
  } catch {
    // 이미 닫힌 채널이면 그냥 넘어간다
  }
  hub.lastOnline = Date.now();
  hub.rebuilding = false;
  connect(hub);
}

/** 끊긴 채로 오래 있는 공간은 새로 연결한다. 화면이 다시 보일 때도 바로 확인한다 */
function checkHubs() {
  const now = Date.now();
  for (const hub of hubs.values()) {
    if (!hub.online && !hub.rebuilding && hub.listeners.size > 0 && now - hub.lastOnline > STUCK_MS) void rebuild(hub);
  }
}
let watching = false;
function watchHubs() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  setInterval(checkHubs, 5000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    checkHubs();
    // 화면을 껐다 켜면 내 자리를 다시 알린다 (서버가 그사이 나를 지웠을 수 있다)
    for (const hub of hubs.values()) if (hub.online && hub.tracked) void hub.ch.track(hub.tracked);
  });
}

function hubFor(name: string): Hub {
  const found = hubs.get(name);
  if (found) return found;
  watchHubs();
  const hub = {
    name,
    listeners: new Set(),
    online: false,
    lastOnline: Date.now(),
    rebuilding: false,
    tracked: null,
    idleTimer: null,
  } as unknown as Hub;
  hubs.set(name, hub);
  connect(hub);
  return hub;
}

function attach(name: string, l: Listener) {
  const hub = hubFor(name);
  if (hub.idleTimer) clearTimeout(hub.idleTimer);
  hub.idleTimer = null;
  hub.listeners.add(l);
  l.status(hub.online);
  if (hub.online) l.sync(hub.ch.presenceState<PeerState>());
  // 연결 전에 send하면 supabase-js가 HTTP로 돌려 보내므로 연결됐을 때만 보낸다
  const broadcast = (event: string, payload: Record<string, unknown>) => {
    if (hub.online) void hub.ch.send({ type: "broadcast", event, payload });
  };
  return {
    track(state: PeerState) {
      hub.tracked = state;
      if (hub.online) void hub.ch.track(state);
    },
    move(state: PeerState) {
      broadcast("move", { id: TAB_ID, x: state.x, y: state.y, pose: state.pose, held: state.held, t: state.t });
    },
    send(text: string) {
      broadcast("say", { id: TAB_ID, text });
    },
    react(emoji: Reaction) {
      broadcast("react", { id: TAB_ID, emoji });
    },
    detach() {
      hub.listeners.delete(l);
      if (hub.listeners.size > 0) return;
      // 잠깐 떨어졌다 다시 붙는 경우(화면이 두 번 열림)를 위해 조금 기다렸다가 안 보이게 한다
      hub.idleTimer = setTimeout(() => {
        hub.idleTimer = null;
        if (hub.listeners.size > 0 || !hub.tracked) return;
        hub.tracked = null;
        broadcast("bye", { id: TAB_ID });
        if (hub.online) void hub.ch.untrack();
      }, 800);
    },
  };
}

function toPeer(id: string, s: PeerState): Peer {
  return {
    id,
    nickname: clean(s.nickname, 10) || "이웃",
    avatar: s.avatar,
    x: s.x,
    y: s.y,
    pose: s.pose,
    held: s.held ?? null,
  };
}

type Move = { x: number; y: number; pose: Pose; held: HeldShare; t: number };

function readMove(p: Payload): (Move & { id: string }) | null {
  if (!p || typeof p.id !== "string") return null;
  const { x, y, pose, t } = p as { x: unknown; y: unknown; pose: unknown; t: unknown };
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (!POSES.includes(pose as Pose)) return null;
  const held = (p.held ?? null) as HeldShare;
  return { id: p.id, x, y, pose: pose as Pose, held, t: typeof t === "number" ? t : 0 };
}

/**
 * 한 공간의 사람 명단. Presence 명단 + move 위치를 합치고,
 * 명단에서 잠깐 빠진 사람은 GRACE_MS 동안 그대로 둔다 (깜빡임 방지).
 */
class Roster {
  private map = new Map<string, { peer: Peer; t: number; goneAt: number | null }>();
  /** 명단에 오기 전에 받은 위치 */
  private early = new Map<string, Move>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private emit: (peers: Peer[]) => void) {}

  get peers(): Peer[] {
    return [...this.map.values()].map((e) => e.peer);
  }

  sync(state: Record<string, PeerState[]>) {
    const now = Date.now();
    const present = new Set<string>();
    for (const [id, metas] of Object.entries(state)) {
      if (id === TAB_ID) continue;
      const last = metas[metas.length - 1];
      if (!validState(last)) continue;
      present.add(id);
      let peer = toPeer(id, last);
      let t = typeof last.t === "number" ? last.t : 0;
      const cur = this.map.get(id);
      // move로 받은 위치가 더 새것이면 그것을 쓴다
      const newer = [cur && { ...cur.peer, t: cur.t }, this.early.get(id)].find((m) => m && m.t > t);
      if (newer) {
        peer = { ...peer, x: newer.x, y: newer.y, pose: newer.pose, held: newer.held };
        t = newer.t;
      }
      this.early.delete(id);
      this.map.set(id, { peer, t, goneAt: null });
    }
    for (const [id, e] of this.map) {
      if (!present.has(id) && e.goneAt === null) e.goneAt = now;
    }
    this.schedule();
    this.emit(this.peers);
  }

  move(payload: Payload) {
    const m = readMove(payload);
    if (!m || m.id === TAB_ID) return;
    const e = this.map.get(m.id);
    if (!e) {
      const prev = this.early.get(m.id);
      if (!prev || prev.t <= m.t) this.early.set(m.id, m);
      return;
    }
    if (m.t < e.t) return;
    e.peer = { ...e.peer, x: m.x, y: m.y, pose: m.pose, held: m.held };
    e.t = m.t;
    // 움직이고 있으면 아직 여기 있는 사람이다
    if (e.goneAt !== null) e.goneAt = Date.now();
    this.emit(this.peers);
  }

  bye(payload: Payload) {
    const id = typeof payload?.id === "string" ? payload.id : "";
    this.early.delete(id);
    if (this.map.delete(id)) this.emit(this.peers);
  }

  private schedule() {
    if (this.timer) return;
    let first = Infinity;
    for (const e of this.map.values()) if (e.goneAt !== null) first = Math.min(first, e.goneAt);
    if (first === Infinity) return;
    this.timer = setTimeout(() => this.sweep(), Math.max(0, first + GRACE_MS - Date.now()) + 50);
  }

  private sweep() {
    this.timer = null;
    const now = Date.now();
    let changed = false;
    for (const [id, e] of this.map) {
      if (e.goneAt !== null && now - e.goneAt >= GRACE_MS) {
        this.map.delete(id);
        changed = true;
      }
    }
    this.schedule();
    if (changed) this.emit(this.peers);
  }

  clear() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.map.clear();
    this.early.clear();
  }
}

/**
 * space가 null이면 아무 데도 들어가지 않는다 (My홈 등).
 * update로 내 위치를 알리고, say로 말풍선을 보낸다. 받은 말풍선은 bubbles[id]에 4초 동안 있다.
 */
export function useSpace(
  space: string | null,
  me: { nickname: string; avatar: Avatar } | null,
  onSay?: (id: string, text: string) => void,
  onReact?: (emoji: Reaction, id: string) => void,
) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [bubbles, setBubbles] = useState<Record<string, string>>({});
  const [online, setOnline] = useState(false);
  const linkRef = useRef<ReturnType<typeof attach> | null>(null);
  const stateRef = useRef<PeerState | null>(null);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTrackRef = useRef(0);
  const onSayRef = useRef(onSay);
  useEffect(() => {
    onSayRef.current = onSay;
  }, [onSay]);
  const onReactRef = useRef(onReact);
  useEffect(() => {
    onReactRef.current = onReact;
  }, [onReact]);
  const lastReactRef = useRef(0);
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const ready = me !== null;

  useEffect(() => {
    if (!space || !ready) return;
    const roster = new Roster(setPeers);
    const link = attach(`dsd:${space}`, {
      sync: (state) => roster.sync(state),
      move: (payload) => roster.move(payload),
      bye: (payload) => roster.bye(payload),
      status: setOnline,
      react: (payload) => {
        const id = typeof payload?.id === "string" ? payload.id : "";
        if (id && isReaction(payload?.emoji)) onReactRef.current?.(payload.emoji, id);
      },
      say: (payload) => {
        const id = typeof payload?.id === "string" ? payload.id : "";
        const text = clean(payload?.text, CHAT_MAX);
        if (!id || !text) return;
        onSayRef.current?.(id, text);
        setBubbles((b) => ({ ...b, [id]: text }));
        setTimeout(() => {
          setBubbles((b) => {
            if (b[id] !== text) return b;
            const next = { ...b };
            delete next[id];
            return next;
          });
        }, BUBBLE_MS);
      },
    });
    linkRef.current = link;

    return () => {
      if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
      if (trackTimerRef.current) clearTimeout(trackTimerRef.current);
      moveTimerRef.current = null;
      trackTimerRef.current = null;
      lastTrackRef.current = 0;
      linkRef.current = null;
      stateRef.current = null;
      roster.clear();
      link.detach();
      setOnline(false);
      setPeers([]);
      setBubbles({});
    };
  }, [space, ready]);

  /**
   * 내 상태를 바꿔 알린다. 처음 위치를 알기 전에는 남에게 보이지 않는다.
   * 위치는 0.25초에 한 번 move로, 명단(presence)은 2초에 한 번 이하로 보낸다.
   */
  const update = useCallback((patch: Partial<PeerState>) => {
    const m = meRef.current;
    if (!m) return;
    stateRef.current = { x: 0, y: 0, pose: "stand", held: null, ...stateRef.current, ...patch, nickname: m.nickname, avatar: m.avatar };
    const stamp = () => {
      if (!stateRef.current) return null;
      stateRef.current = { ...stateRef.current, t: Date.now() };
      return stateRef.current;
    };
    if (!moveTimerRef.current) {
      moveTimerRef.current = setTimeout(() => {
        moveTimerRef.current = null;
        const s = stamp();
        if (s) linkRef.current?.move(s);
      }, MOVE_MS);
    }
    if (!trackTimerRef.current) {
      const wait = lastTrackRef.current === 0 ? MOVE_MS : Math.max(MOVE_MS, lastTrackRef.current + TRACK_MS - Date.now());
      trackTimerRef.current = setTimeout(() => {
        trackTimerRef.current = null;
        lastTrackRef.current = Date.now();
        const s = stamp();
        if (s) linkRef.current?.track(s);
      }, wait);
    }
  }, []);

  /** 같은 공간 사람들에게 말풍선을 보낸다 (내 화면 말풍선은 부르는 쪽이 띄운다) */
  const say = useCallback((text: string) => {
    const t = clean(text, CHAT_MAX);
    if (t) linkRef.current?.send(t);
  }, []);

  /** 같은 공간 사람들에게 리액션을 보낸다. 너무 자주 누르면 false (내 화면에는 부르는 쪽이 띄운다) */
  const react = useCallback((emoji: Reaction) => {
    const now = Date.now();
    if (now - lastReactRef.current < REACT_GAP_MS) return false;
    lastReactRef.current = now;
    linkRef.current?.react(emoji);
    return true;
  }, []);

  return { peers, bubbles, online, update, say, react };
}

export type HeardSay = { key: number; space: string; id: string; nickname: string; text: string };

/**
 * 전광판(/board)용: 여러 공간을 보기만 한다. 나는 track하지 않아서 아무에게도 보이지 않는다.
 * peersBySpace[공간] = 그 공간 사람들, onSay로 들은 말풍선을 알려 준다.
 */
export function useWatch(
  spaces: string[],
  onSay?: (s: HeardSay) => void,
  onReact?: (space: string, emoji: Reaction, id: string) => void,
) {
  const [peersBySpace, setPeersBySpace] = useState<Record<string, Peer[]>>({});
  const [online, setOnline] = useState(false);
  const onSayRef = useRef(onSay);
  useEffect(() => {
    onSayRef.current = onSay;
  }, [onSay]);
  const onReactRef = useRef(onReact);
  useEffect(() => {
    onReactRef.current = onReact;
  }, [onReact]);
  const key = spaces.join(",");

  useEffect(() => {
    const list = key.split(",").filter(Boolean);
    let seq = 0;
    const rosters: Roster[] = [];
    const links = list.map((space) => {
      const roster = new Roster((peers) => setPeersBySpace((cur) => ({ ...cur, [space]: peers })));
      rosters.push(roster);
      return attach(`dsd:${space}`, {
        sync: (state) => roster.sync(state),
        move: (payload) => roster.move(payload),
        bye: (payload) => roster.bye(payload),
        status: (on) => {
          if (on) setOnline(true);
        },
        react: (payload) => {
          const id = typeof payload?.id === "string" ? payload.id : "";
          if (id && isReaction(payload?.emoji)) onReactRef.current?.(space, payload.emoji, id);
        },
        say: (payload) => {
          const id = typeof payload?.id === "string" ? payload.id : "";
          const text = clean(payload?.text, CHAT_MAX);
          if (!id || !text) return;
          seq += 1;
          const nickname = roster.peers.find((p) => p.id === id)?.nickname ?? "이웃";
          onSayRef.current?.({ key: Date.now() * 100 + (seq % 100), space, id, nickname, text });
        },
      });
    });

    return () => {
      for (const r of rosters) r.clear();
      for (const l of links) l.detach();
      setPeersBySpace({});
      setOnline(false);
    };
  }, [key]);

  return { peersBySpace, online };
}

