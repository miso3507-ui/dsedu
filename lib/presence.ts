"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { Avatar } from "@/lib/storage";

// (3-b) 같은 공간(마을 또는 건물·층) 사람 보기와 인사·채팅.
// Supabase Realtime Presence(누가 어디 있는지)와 Broadcast(말풍선)를 쓴다. DB에는 아무것도 저장하지 않는다.

export type Pose = "stand" | "sit" | "lie" | "swim";
export type HeldShare = { kind: "cup" | "book" | "pizza"; color: string } | null;

/** 남에게 보내는 내 상태. 마을은 x·y가 지도 픽셀, 방은 x·y가 % */
export type PeerState = {
  nickname: string;
  avatar: Avatar;
  x: number;
  y: number;
  pose: Pose;
  held: HeldShare;
};

export type Peer = PeerState & { id: string };

export const CHAT_MAX = 40;
const TRACK_MS = 250;
const BUBBLE_MS = 4000;

function sessionId(): string {
  // 탭마다 다른 값. 사람을 알아보는 값이 아니고 새로고침하면 바뀐다.
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "";

function validState(v: unknown): v is PeerState {
  const s = v as PeerState;
  return (
    !!s &&
    typeof s.nickname === "string" &&
    !!s.avatar &&
    Number.isFinite(s.x) &&
    Number.isFinite(s.y) &&
    ["stand", "sit", "lie", "swim"].includes(s.pose)
  );
}

/**
 * supabase-js는 같은 이름 채널이 남아 있으면 새로 만들지 않고 그걸 돌려준다.
 * 화면을 옮기거나 화면이 두 번 열릴 때 닫히는(닫힐) 채널을 돌려받으면 조용히 끊겨 남에게 안 보이고 움직임도 안 간다.
 * 그래서 같은 이름 채널은 열기·닫기를 차례대로 하고, 열 때 남은 것을 먼저 닫는다.
 */
const locks = new Map<string, Promise<unknown>>();

/** 같은 이름 채널의 열기·닫기를 한 줄로 세워 차례대로 한다 */
function inOrder<T>(topic: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(topic) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    topic,
    next.catch(() => undefined),
  );
  return next;
}

/** 남아 있는 같은 이름 채널을 다 닫고 새로 연다. ready(ch)는 차례 안에서 불러 구독까지 마친다 */
function openChannel(
  name: string,
  opts: Parameters<ReturnType<typeof getBrowserSupabase>["channel"]>[1],
  ready: (ch: RealtimeChannel) => void,
): Promise<RealtimeChannel> {
  const topic = `realtime:${name}`;
  return inOrder(topic, async () => {
    const sb = getBrowserSupabase();
    for (const c of sb.getChannels()) {
      if (c.topic === topic) await sb.removeChannel(c);
    }
    const ch = sb.channel(name, opts);
    ready(ch);
    return ch;
  });
}

function closeChannel(ch: RealtimeChannel) {
  void inOrder(ch.topic, async () => {
    const sb = getBrowserSupabase();
    // 이미 다음 화면이 같은 이름으로 새로 열었으면 그건 건드리지 않는다
    if (sb.getChannels().includes(ch)) await sb.removeChannel(ch);
  }).catch(() => undefined);
}

/**
 * space가 null이면 아무 데도 들어가지 않는다 (My홈 등).
 * update로 내 위치를 알리고, say로 말풍선을 보낸다. 받은 말풍선은 bubbles[id]에 4초 동안 있다.
 */
export function useSpace(
  space: string | null,
  me: { nickname: string; avatar: Avatar } | null,
  onSay?: (id: string, text: string) => void,
) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [bubbles, setBubbles] = useState<Record<string, string>>({});
  const [online, setOnline] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const stateRef = useRef<PeerState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef<string>("");
  const onSayRef = useRef(onSay);
  useEffect(() => {
    onSayRef.current = onSay;
  }, [onSay]);
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const ready = me !== null;

  useEffect(() => {
    if (!space || !ready) return;
    if (!idRef.current) idRef.current = sessionId();
    const myId = idRef.current;
    let cancelled = false;
    let channel: RealtimeChannel | null = null;

    const bind = (ch: RealtimeChannel) => {
      channel = ch;
      channelRef.current = ch;

      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<PeerState>();
        const list: Peer[] = [];
        for (const [id, metas] of Object.entries(state)) {
          if (id === myId) continue;
          const last = metas[metas.length - 1];
          if (validState(last)) {
            list.push({
              id,
              nickname: clean(last.nickname, 10) || "이웃",
              avatar: last.avatar,
              x: last.x,
              y: last.y,
              pose: last.pose,
              held: last.held ?? null,
            });
          }
        }
        setPeers(list);
      })
        .on("broadcast", { event: "say" }, ({ payload }) => {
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
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setOnline(true);
            if (stateRef.current) void ch.track(stateRef.current);
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setOnline(false);
          }
        });
    };

    openChannel(`dsd:${space}`, { config: { presence: { key: myId }, broadcast: { self: false } } }, (ch) => {
      if (!cancelled) bind(ch);
    })
      .then((ch) => {
        if (cancelled) closeChannel(ch);
      })
      .catch((err) => console.error("[presence]", err));

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      channelRef.current = null;
      setOnline(false);
      setPeers([]);
      setBubbles({});
      stateRef.current = null;
      if (channel) closeChannel(channel);
    };
  }, [space, ready]);

  /** 내 상태를 바꿔 알린다. 처음 위치를 알기 전에는 남에게 보이지 않는다. 0.25초에 한 번으로 모은다 */
  const update = useCallback((patch: Partial<PeerState>) => {
    const m = meRef.current;
    if (!m) return;
    stateRef.current = { x: 0, y: 0, pose: "stand", held: null, ...stateRef.current, ...patch, nickname: m.nickname, avatar: m.avatar };
    if (timerRef.current) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (stateRef.current) channelRef.current?.track(stateRef.current);
    }, TRACK_MS);
  }, []);

  /** 같은 공간 사람들에게 말풍선을 보낸다 (내 화면 말풍선은 부르는 쪽이 띄운다) */
  const say = useCallback((text: string) => {
    const t = clean(text, CHAT_MAX);
    if (!t) return;
    channelRef.current?.send({ type: "broadcast", event: "say", payload: { id: idRef.current, text: t } });
  }, []);

  return { peers, bubbles, online, update, say };
}

export type HeardSay = { key: number; space: string; id: string; nickname: string; text: string };

/**
 * 전광판(/board)용: 여러 공간을 보기만 한다. 나는 track하지 않아서 아무에게도 보이지 않는다.
 * peersBySpace[공간] = 그 공간 사람들, onSay로 들은 말풍선을 알려 준다.
 */
export function useWatch(spaces: string[], onSay?: (s: HeardSay) => void) {
  const [peersBySpace, setPeersBySpace] = useState<Record<string, Peer[]>>({});
  const [online, setOnline] = useState(false);
  const onSayRef = useRef(onSay);
  useEffect(() => {
    onSayRef.current = onSay;
  }, [onSay]);
  const key = spaces.join(",");

  useEffect(() => {
    const list = key.split(",").filter(Boolean);
    let cancelled = false;
    let seq = 0;
    const channels: RealtimeChannel[] = [];

    for (const space of list) {
      const bind = (ch: RealtimeChannel) => {
        channels.push(ch);
        const peersOf = new Map<string, Peer>();
        ch.on("presence", { event: "sync" }, () => {
          peersOf.clear();
          for (const [id, metas] of Object.entries(ch.presenceState<PeerState>())) {
            const last = metas[metas.length - 1];
            if (!validState(last)) continue;
            peersOf.set(id, {
              id,
              nickname: clean(last.nickname, 10) || "이웃",
              avatar: last.avatar,
              x: last.x,
              y: last.y,
              pose: last.pose,
              held: last.held ?? null,
            });
          }
          setPeersBySpace((cur) => ({ ...cur, [space]: [...peersOf.values()] }));
        })
          .on("broadcast", { event: "say" }, ({ payload }) => {
            const id = typeof payload?.id === "string" ? payload.id : "";
            const text = clean(payload?.text, CHAT_MAX);
            if (!id || !text) return;
            seq += 1;
            onSayRef.current?.({ key: Date.now() * 100 + (seq % 100), space, id, nickname: peersOf.get(id)?.nickname ?? "이웃", text });
          })
          .subscribe((status) => {
            if (status === "SUBSCRIBED") setOnline(true);
          });
      };
      openChannel(`dsd:${space}`, { config: { presence: { key: `watch-${space}` } } }, (ch) => {
        if (!cancelled) bind(ch);
      })
        .then((ch) => {
          if (cancelled) closeChannel(ch);
        })
        .catch((err) => console.error("[watch]", err));
    }

    return () => {
      cancelled = true;
      for (const ch of channels) closeChannel(ch);
      setPeersBySpace({});
      setOnline(false);
    };
  }, [key]);

  return { peersBySpace, online };
}
