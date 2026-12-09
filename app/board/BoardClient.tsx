"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import Character from "@/components/Character";
import { useCourses } from "@/components/useCourses";
import { BUILDING_NAMES, FLOORS } from "@/lib/buildings";
import { formatCourseWhen, kstDateKey } from "@/lib/date";
import { useWatch, type HeardSay, type Peer } from "@/lib/presence";
import { spotOf } from "@/lib/village-map";
import type { VillageController } from "@/components/village/createGame";
import styles from "./board.module.css";

const HALLS = ["hq", "training"] as const;
const SPACES = ["village", ...HALLS.flatMap((b) => FLOORS[b].map((f) => `${b}-${f.floor}`))];
const FACES = 6;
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
  const [qr, setQr] = useState<string | null>(null);

  // 이 화면 주소의 첫 화면(/)으로 들어오는 QR
  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/`, { width: 360, margin: 1, color: { dark: "#4A3F35", light: "#FFFFFF" } })
      .then(setQr)
      .catch((err) => console.error("[qr]", err));
  }, []);

  const onSay = useCallback((s: HeardSay) => {
    if (s.space === "village") gameRef.current?.sayPeer(s.id, s.text);
    setFeed((f) => [{ ...s, at: Date.now() }, ...f].slice(0, FEED_MAX));
  }, []);
  const { peersBySpace, online } = useWatch(SPACES, onSay);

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

  const total = SPACES.reduce((n, s) => n + (peersBySpace[s]?.length ?? 0), 0);
  const todayKey = now ? kstDateKey(now) : null;
  const today = todayKey ? courses.courses.filter((c) => kstDateKey(new Date(c.starts_at)) === todayKey) : [];
  const clock = now ? now.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <div className={styles.board}>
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
        <span className={styles.clock}>{clock}</span>
      </header>

      <div className={styles.body}>
        <section className={styles.mapCard} aria-label="마을">
          <div className={styles.mapTitle}>
            마을 <span>{village.length}명</span>
          </div>
          <div ref={hostRef} className={styles.map} />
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

        <aside className={styles.side}>
          <section className={`${styles.card} ${styles.join}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt="대신동 접속 QR" className={styles.qr} /> : <div className={styles.qr} />}
            <div>
              <h2 className={styles.cardTitle}>휴대폰으로 찍고 들어오세요</h2>
              <p className={styles.empty}>별명만 정하면 이 마을에 내 캐릭터가 나타나요</p>
            </div>
          </section>

          {HALLS.map((b) => (
            <section key={b} className={styles.card}>
              <h2 className={styles.cardTitle}>{BUILDING_NAMES[b]}</h2>
              <ul className={styles.floors}>
                {[...FLOORS[b]].reverse().map((f) => {
                  const people = peersBySpace[`${b}-${f.floor}`] ?? [];
                  return (
                    <li key={f.floor} className={styles.floor}>
                      <span className={styles.floorNo}>{f.floor}층</span>
                      <span className={styles.floorName}>{f.name}</span>
                      <Faces people={people} />
                      <span className={people.length ? styles.countOn : styles.count}>{people.length}명</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>방금 들린 말</h2>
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

          {today.length > 0 ? (
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>오늘의 교육</h2>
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
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/** 층에 있는 사람 얼굴 몇 개 + 나머지 수 */
function Faces({ people }: { people: Peer[] }) {
  if (people.length === 0) return <span className={styles.faces} />;
  return (
    <span className={styles.faces}>
      {people.slice(0, FACES).map((p) => (
        <span key={p.id} className={styles.face} title={p.nickname}>
          <Character nickname={p.nickname} avatar={p.avatar} size={30} />
        </span>
      ))}
      {people.length > FACES ? <span className={styles.more}>+{people.length - FACES}</span> : null}
    </span>
  );
}
