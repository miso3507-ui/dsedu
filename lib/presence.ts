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

/** 이 탭의 presence 이름. 화면을 옮겨도 같은 값이라 다시 붙을 때 같은 사람으로 보인다 (새로고침하면 바뀐다) */
const TAB_ID = typeof window === "undefined" ? "" : sessionId();

type Listener = {
  sync: (state: Record<string, PeerState[]>) => void;
  say: (payload: { id?: unknown; text?: unknown } | undefined) => void;
  status: (online: boolean) => void;
};

type Hub = {
  ch: RealtimeChannel;
  listeners: Set<Listener>;
  online: boolean;
  tracked: PeerState | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
};

/**
 * 공간마다 채널을 하나만 열어 두고 화면들이 거기에 붙었다 뗐다 한다. 채널은 닫지 않는다.
 * supabase-js는 같은 이름 채널을 이름으로만 구분해서, 닫고 다시 열면(화면 이동·두 번 열림)
 * 닫히는 채널이 새 채널까지 지워 조용히 끊기고 서로 움직임이 안 보였다.
 * 화면을 떠나면 untrack만 해서 남에게 안 보이게 한다.
 */
const hubs = new Map<string, Hub>();

function hubFor(name: string): Hub {
  const found = hubs.get(name);
  if (found) return found;
  const ch = getBrowserSupabase().channel(name, {
    config: { presence: { key: TAB_ID }, broadcast: { self: false } },
  });
  const hub: Hub = { ch, listeners: new Set(), online: false, tracked: null, idleTimer: null };
  hubs.set(name, hub);
  ch.on("presence", { event: "sync" }, () => {
    const state = ch.presenceState<PeerState>();
    for (const l of hub.listeners) l.sync(state);
  })
    .on("broadcast", { event: "say" }, ({ payload }) => {
      for (const l of hub.listeners) l.say(payload);
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        hub.online = true;
        // 다시 연결되면 내 자리를 다시 알린다
        if (hub.tracked) void ch.track(hub.tracked);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        hub.online = false;
      } else return;
      for (const l of hub.listeners) l.status(hub.online);
    });
  return hub;
}

function attach(name: string, l: Listener) {
  const hub = hubFor(name);
  if (hub.idleTimer) clearTimeout(hub.idleTimer);
  hub.idleTimer = null;
  hub.listeners.add(l);
  l.status(hub.online);
  if (hub.online) l.sync(hub.ch.presenceState<PeerState>());
  return {
    track(state: PeerState) {
      hub.tracked = state;
      if (hub.online) void hub.ch.track(state);
    },
    send(text: string) {
      void hub.ch.send({ type: "broadcast", event: "say", payload: { id: TAB_ID, text } });
    },
    detach() {
      hub.listeners.delete(l);
      if (hub.listeners.size > 0) return;
      // 잠깐 떨어졌다 다시 붙는 경우(화면이 두 번 열림)를 위해 조금 기다렸다가 안 보이게 한다
      hub.idleTimer = setTimeout(() => {
        hub.idleTimer = null;
        if (hub.listeners.size > 0 || !hub.tracked) return;
        hub.tracked = null;
        if (hub.online) void hub.ch.untrack();
      }, 800);
    },
  };
}

function toPeers(state: Record<string, PeerState[]>, skip: string): Peer[] {
  const list: Peer[] = [];
  for (const [id, metas] of Object.entries(state)) {
    if (id === skip) continue;
    const last = metas[metas.length - 1];
    if (!validState(last)) continue;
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
  return list;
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
  const linkRef = useRef<ReturnType<typeof attach> | null>(null);
  const stateRef = useRef<PeerState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    const link = attach(`dsd:${space}`, {
      sync: (state) => setPeers(toPeers(state, TAB_ID)),
      status: setOnline,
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
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      linkRef.current = null;
      stateRef.current = null;
      link.detach();
      setOnline(false);
      setPeers([]);
      setBubbles({});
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
      if (stateRef.current) linkRef.current?.track(stateRef.current);
    }, TRACK_MS);
  }, []);

  /** 같은 공간 사람들에게 말풍선을 보낸다 (내 화면 말풍선은 부르는 쪽이 띄운다) */
  const say = useCallback((text: string) => {
    const t = clean(text, CHAT_MAX);
    if (t) linkRef.current?.send(t);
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
    let seq = 0;
    const links = list.map((space) => {
      let peers: Peer[] = [];
      return attach(`dsd:${space}`, {
        sync: (state) => {
          peers = toPeers(state, TAB_ID);
          setPeersBySpace((cur) => ({ ...cur, [space]: peers }));
        },
        status: (on) => {
          if (on) setOnline(true);
        },
        say: (payload) => {
          const id = typeof payload?.id === "string" ? payload.id : "";
          const text = clean(payload?.text, CHAT_MAX);
          if (!id || !text) return;
          seq += 1;
          const nickname = peers.find((p) => p.id === id)?.nickname ?? "이웃";
          onSayRef.current?.({ key: Date.now() * 100 + (seq % 100), space, id, nickname, text });
        },
      });
    });

    return () => {
      for (const l of links) l.detach();
      setPeersBySpace({});
      setOnline(false);
    };
  }, [key]);

  return { peersBySpace, online };
}
