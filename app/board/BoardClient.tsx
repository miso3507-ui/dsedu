"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import Character from "@/components/Character";
import { HeldIcon } from "@/components/CafeLibrary";
import RoomScene from "@/components/RoomScene";
import { useCourses } from "@/components/useCourses";
import { todayEvents } from "@/lib/village-events";
import CatBanner from "@/components/CatBanner";
import LiveBoard from "@/components/LiveBoard";
import BoardWall from "@/components/BoardWall";
import { useLive } from "@/lib/useLive";
import { useCatGame } from "@/lib/useCatGame";
import type { Reaction } from "@/lib/presence";
import { BUILDING_NAMES, FLOORS } from "@/lib/buildings";
import { formatCourseWhen, kstDateKey } from "@/lib/date";
import { useWatch, type HeardSay } from "@/lib/presence";
import { useRoomNotes } from "@/lib/useRoomNotes";
import { BANNER_DEFAULT } from "@/lib/room-notes";
import { spotOf } from "@/lib/village-map";
import type { VillageController } from "@/components/village/createGame";
import { BGM_SONGS, playBgm, stopBgm } from "@/lib/music";
import styles from "./board.module.css";

const HALLS = ["hq", "training"] as const;
const SPACES = ["village", ...HALLS.flatMap((b) => FLOORS[b].map((f) => `${b}-${f.floor}`))];
const FEED_MAX = 6;
const FEED_MS = 30_000;

function spaceName(space: string) {
  if (space === "village") return "마을";
  const [b, f] = space.split("-") as ["hq" | "training", string];
  const floor = FLOORS[b]?.find((x) => String(x.floor) === f);
  return `${BUILDING_NAMES[b]} ${f}층${floor ? ` ${floor.name}` : ""}`;
}

type Heard = HeardSay & { at: number };

// 모두 보기 전광판
export default function BoardClient() {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<VillageController | null>(null);
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "error">("loading");
  const [feed, setFeed] = useState<Heard[]>([]);
  const [now, setNow] = useState<Date | null>(null);
  const courses = useCourses();
  // 가로로 보기: 세로로 긴 마을을 옆으로 돌려 넓은 화면에 꽉 차게
  const [landscape, setLandscape] = useState(false);
  /** 마을 자리에 자유 게시판을 크게 보여 준다 */
  const [wallBig, setWallBig] = useState(false);
  // 같이 볼 때 강의장 스피커로 까는 배경음악. 이 화면에서만 나오고, 휴대폰에는 보내지 않는다
  const [bgm, setBgm] = useState<string | null>(null);
  useEffect(() => () => stopBgm(), []);
  useEffect(() => {
    gameRef.current?.setLandscape(landscape);
  }, [landscape, mapStatus]);
  const [qr, setQr] = useState<string | null>(null);

  // 이 화면 주소의 첫 화면(/)으로 들어오는 QR
  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/`, { width: 360, margin: 1, color: { dark: "#4A3F35", light: "#FFFFFF" } })
      .then(setQr)
      .catch((err) => console.error("[qr]", err));
  }, []);

  // 층 안 사람들 말풍선: `공간:id` → 말 (4초)
  const [said, setSaid] = useState<Record<string, string>>({});
  const onSay = useCallback((s: HeardSay) => {
    if (s.space === "village") gameRef.current?.sayPeer(s.id, s.text);
    else {
      const k = `${s.space}:${s.id}`;
      setSaid((cur) => ({ ...cur, [k]: s.text }));
      setTimeout(() => {
        setSaid((cur) => {
          if (cur[k] !== s.text) return cur;
          const next = { ...cur };
          delete next[k];
          return next;
        });
      }, 4000);
    }
    setFeed((f) => [{ ...s, at: Date.now() }, ...f].slice(0, FEED_MAX));
  }, []);
  // 방마다 떠오르는 리액션 이모지
  const [floatersBySpace, setFloatersBySpace] = useState<Record<string, { id: number; emoji: string; x: number }[]>>({});
  const onReact = useCallback((space: string, emoji: Reaction, id: string) => {
    if (space === "village") {
      gameRef.current?.react(emoji, id);
      return;
    }
    const f = { id: Date.now() + Math.random(), emoji, x: 12 + Math.random() * 76 };
    setFloatersBySpace((cur) => ({ ...cur, [space]: [...(cur[space] ?? []).slice(-19), f] }));
    setTimeout(
      () => setFloatersBySpace((cur) => ({ ...cur, [space]: (cur[space] ?? []).filter((o) => o.id !== f.id) })),
      2000,
    );
  }, []);
  const { peersBySpace, online } = useWatch(SPACES, onSay, onReact);
  const notes = useRoomNotes();

  // 시계, 그리고 30초 지난 말은 목록에서 뺀다
  useEffect(() => {
    const tick = () => {
      setNow(new Date());
      setFeed((f) => f.filter((s) => Date.now() - s.at < FEED_MS));
    };
    tick();
    const t = setInterval(tick, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!hostRef.current) return;
    const host = hostRef.current;
    let destroyed = false;
    (async () => {
      try {
        await document.fonts.ready;
        const { createVillageGame } = await import("@/components/village/createGame");
        if (destroyed) return;
        const fontFamily = getComputedStyle(document.body).getPropertyValue("--font-title").trim() || "sans-serif";
        gameRef.current = createVillageGame(host, {
          nickname: "",
          avatar: { shirt: 0, hair: 0 },
          fontFamily,
          start: spotOf("home").door,
          onEnter: () => {},
          viewer: true,
        });
        setMapStatus("ready");
      } catch (err) {
        console.error("[board]", err);
        if (!destroyed) setMapStatus("error");
      }
    })();
    return () => {
      destroyed = true;
      gameRef.current?.destroy();
      gameRef.current = null;
    };
  }, []);

  const village = useMemo(() => peersBySpace.village ?? [], [peersBySpace]);
  useEffect(() => {
    gameRef.current?.setPeers(village);
  }, [village, mapStatus]);

  // 고양이 찾기: 전광판에서는 숨은 자리까지 다 보인다 (보기만)
  const { game: catGame } = useCatGame();
  const playing = catGame?.status === "playing" ? catGame : null;
  useEffect(() => {
    if (mapStatus === "ready") gameRef.current?.setCat(playing?.place === "village" ? { x: playing.x, y: playing.y } : null);
  }, [playing, mapStatus]);

  // 강의 도우미: 공터 OX 팻말 + 아래쪽 큰 판
  const { view: live } = useLive();
  const oxKey = JSON.stringify(
    live.ox ? { o: live.ox.o, x: live.ox.x, answer: live.ox.answer, open: live.ox.status === "open" } : null,
  );
  useEffect(() => {
    if (mapStatus === "ready") gameRef.current?.setOx(JSON.parse(oxKey));
  }, [oxKey, mapStatus]);

  // 오늘 교육이 있는 건물에 현수막
  useEffect(() => {
    if (mapStatus === "ready") gameRef.current?.setEvents(todayEvents(courses.courses));
  }, [courses.courses, mapStatus]);
  // 마을 입구 플래카드
  const bannerTitle = notes["village-title"] || BANNER_DEFAULT;
  const bannerSub = notes["village-sub"] ?? "";
  useEffect(() => {
    if (mapStatus === "ready") gameRef.current?.setEntrance({ title: bannerTitle, sub: bannerSub });
  }, [bannerTitle, bannerSub, mapStatus]);

  const total = SPACES.reduce((n, s) => n + (peersBySpace[s]?.length ?? 0), 0);
  const todayKey = now ? kstDateKey(now) : null;
  const today = todayKey ? courses.courses.filter((c) => kstDateKey(new Date(c.starts_at)) === todayKey) : [];
  const clock = now ? now.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <div className={styles.board}>
      <CatBanner game={catGame} />
      <LiveBoard view={live} />
      <header className={styles.header}>
        <h1 className={styles.logo}>대신동</h1>
        <p className={styles.total}>
          {!online ? (
            "연결하고 있어요…"
          ) : total > 0 ? (
            <>
              지금 <strong>{total}명</strong>이 대신동에 있어요
            </>
          ) : (
            "아직 아무도 없어요. 휴대폰으로 들어와 보세요!"
          )}
        </p>
        <div className={styles.music} role="group" aria-label="배경음악">
          <button
            type="button"
            className={bgm === null ? styles.musicOn : undefined}
            aria-pressed={bgm === null}
            onClick={() => {
              stopBgm();
              setBgm(null);
            }}
          >
            🔇 끄기
          </button>
          {BGM_SONGS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={bgm === s.id ? styles.musicOn : undefined}
              aria-pressed={bgm === s.id}
              onClick={() => {
                playBgm(s);
                setBgm(s.id);
              }}
            >
              {bgm === s.id ? "🎵 " : ""}
              {s.name}
            </button>
          ))}
        </div>
        <span className={styles.clock}>{clock}</span>
      </header>

      <div className={styles.body}>
        <section className={styles.mapCard} aria-label="마을">
          {wallBig ? null : (
            <div className={styles.mapTitle}>
              마을 <span>{village.length}명</span>
            </div>
          )}
          <div ref={hostRef} className={styles.map} />
          <div className={styles.zoom}>
            <button type="button" onClick={() => setWallBig((v) => !v)}>
              {wallBig ? "🏘️ 마을 보기" : "📝 게시판 크게"}
            </button>
            {wallBig ? null : (
              <button type="button" className={styles.zoomMain} onClick={() => setLandscape((v) => !v)}>
                {landscape ? "세로로 보기" : "가로로 보기"}
              </button>
            )}
          </div>
          {wallBig ? (
            <div className={styles.wallBig}>
              <BoardWall title={styles.wallTitle} big />
            </div>
          ) : null}
          {mapStatus === "loading" ? <div className={styles.overlay}>마을을 불러오고 있어요…</div> : null}
          {mapStatus === "error" ? (
            <div className={styles.overlay}>
              <p>마을을 불러오지 못했어요</p>
              <button type="button" className="btn btnSmall" onClick={() => window.location.reload()}>
                다시 시도
              </button>
            </div>
          ) : null}
        </section>

        <div className={styles.rooms}>
          {wallBig ? null : (
            <section className={styles.card}>
              <BoardWall title={styles.cardTitle} />
            </section>
          )}
          {HALLS.flatMap((b) => FLOORS[b].map((f) => ({ b, f, space: `${b}-${f.floor}` })))
            // 사람이 많은 층이 위로 (같으면 원래 순서)
            .sort((x, y) => (peersBySpace[y.space]?.length ?? 0) - (peersBySpace[x.space]?.length ?? 0))
            .map(({ b, f, space }) => {
              const people = peersBySpace[space] ?? [];
              return (
                <section key={space} className={styles.roomCard}>
                  <div className={styles.roomTitle}>
                    <span className={styles.floorNo}>
                      {BUILDING_NAMES[b]} {f.floor}층
                    </span>
                    <span className={styles.floorName}>{f.name}</span>
                    <span className={people.length ? styles.countOn : styles.count}>{people.length}명</span>
                  </div>
                  <RoomScene
                    kind={f.kind}
                    label={`${BUILDING_NAMES[b]} ${f.floor}층 ${f.name}`}
                    viewer
                    note={notes[space]}
                    cat={playing?.place === space ? { x: playing.x, y: playing.y } : null}
                    floaters={floatersBySpace[space]}
                    others={people.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      pose: p.pose,
                      node: (
                        <Character
                          nickname={p.nickname}
                          avatar={p.avatar}
                          bubble={said[`${space}:${p.id}`] ?? null}
                          size={44}
                          held={p.held ? <HeldIcon held={p.held} /> : null}
                        />
                      ),
                    }))}
                  />
                </section>
              );
            })}

          <section className={`${styles.card} ${styles.join}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt="대신동 접속 QR" className={styles.qr} /> : <div className={styles.qr} />}
            <div>
              <h2 className={styles.cardTitle}>휴대폰으로 찍고 들어오세요</h2>
              <p className={styles.empty}>별명만 정하면 여기에 내 캐릭터가 나타나요</p>
            </div>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>{today.length > 0 ? "오늘의 교육" : "방금 들린 말"}</h2>
            {today.length > 0 ? (
              <ul className={styles.feed}>
                {today.map((c) => (
                  <li key={c.id}>
                    <span className={styles.said}>{c.title}</span>
                    <span className={styles.who}>
                      {formatCourseWhen(c.starts_at, c.ends_at)} · {BUILDING_NAMES[c.building]} {c.room}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {today.length > 0 ? <h2 className={`${styles.cardTitle} ${styles.second}`}>방금 들린 말</h2> : null}
            {feed.length === 0 ? (
              <p className={styles.empty}>채팅이나 인사를 하면 여기에 떠요</p>
            ) : (
              <ul className={styles.feed}>
                {feed.map((s) => (
                  <li key={s.key}>
                    <span className={styles.who}>
                      {s.nickname} · {spaceName(s.space)}
                    </span>
                    <span className={styles.said}>{s.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
