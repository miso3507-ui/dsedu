"use client";

import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import type { RoomKind } from "@/lib/buildings";
import { CAT_DATA_URI } from "@/lib/cat";
import { getPlantWater, setPlantWater } from "@/lib/storage";
import styles from "./RoomScene.module.css";

// 건물 안 방 그림. 층마다 가구만 다르다. (CSS로 직접 그림)
// 바닥을 누르면 캐릭터가 걸어가고, 반짝이는 가구를 누르면 앉기·눕기·물 주기를 한다.

export type Seat = "desk" | "chair" | "bench" | "stool";

/** 방마다 앉는 자리의 높이와 앞판 모양 (bottom %) */
const SEATS: Partial<Record<RoomKind, { seat: Seat; y: number }>> = {
  home: { seat: "desk", y: 26 },
  meeting: { seat: "desk", y: 24 },
  classroom: { seat: "desk", y: 26 },
  hall: { seat: "chair", y: 12 },
  cafe: { seat: "stool", y: 14 },
  comics: { seat: "stool", y: 22 },
};

/** 눌러서 쓰는 가구. cafe·library는 창을 여는 일이라 방 밖(부모)에서 처리한다 */
export type RoomObject =
  | "seat"
  | "bed"
  | "plant"
  | "cafe"
  | "library"
  | "libguide"
  | "cafeguide"
  | "cyber"
  | "pizza"
  | "comics"
  | "music";

type Rect = { left: number; top: number; width: number; height: number };

type Pose =
  | { type: "stand"; x: number; y: number }
  | { type: "sit"; x: number }
  | { type: "lie"; x: number; y: number; bottomPx: number; blanket: Rect };

/** 같은 층의 다른 사람 (자리·자세만 받아 그린다) */
export type RoomOther = { id: string; x: number; y: number; pose: string; node: ReactNode };
/** 내 자리·자세를 알릴 때. x·y는 방 안 % */
export type RoomPose = { x: number; y: number; pose: "stand" | "sit" | "lie" };

type Props = {
  kind: RoomKind;
  label: string;
  children?: ReactNode;
  /** 카페 카운터·책장을 눌렀을 때 */
  onOpen?: (obj: "cafe" | "library" | "libguide" | "cafeguide" | "cyber" | "pizza" | "comics" | "music") => void;
  /** 전축에서 노래가 나오는 중 (음표가 떠오른다) */
  music?: boolean;
  /** 캐릭터 말풍선 */
  onSay?: (text: string) => void;
  /** 같은 층의 다른 사람들 */
  others?: RoomOther[];
  /** 내 자리·자세가 바뀔 때 */
  onPose?: (p: RoomPose) => void;
  /** 전광판: 내 캐릭터 없이 보기만 한다 (눌러도 아무 일 없음) */
  viewer?: boolean;
  /** 칠판 한마디 (관리자가 쓴 글). 회의실·교육장·강당에만 보인다 */
  note?: string;
  /** 숨은 고양이 (방 안 %). 누르면 그 자리로 가서 onCat */
  cat?: { x: number; y: number } | null;
  onCat?: () => void;
  /** 둥실 떠오르는 리액션 이모지 */
  floaters?: { id: number; emoji: string; x: number }[];
};

export default function RoomScene({ kind, label, children, onOpen, onSay, others, onPose, music, viewer, note, cat, onCat, floaters }: Props) {
  const [pose, setPose] = useState<Pose>({ type: "stand", x: 50, y: 10 });
  const [water, setWater] = useState(0);
  const [drops, setDrops] = useState(false);
  const seat = SEATS[kind];

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWater(getPlantWater());
  }, []);

  useEffect(() => {
    if (viewer) return;
    if (pose.type === "stand") onPose?.({ x: pose.x, y: pose.y, pose: "stand" });
    else if (pose.type === "sit") onPose?.({ x: pose.x, y: seat?.y ?? 20, pose: "sit" });
    else onPose?.({ x: pose.x, y: pose.y, pose: "lie" });
  }, [pose, seat, onPose, viewer]);

  useEffect(() => {
    if (!drops) return;
    const t = setTimeout(() => setDrops(false), 1400);
    return () => clearTimeout(t);
  }, [drops]);

  const taken = (p: string, x: number) => (others ?? []).some((o) => o.pose === p && Math.abs(o.x - x) < 7);

  function onTap(e: MouseEvent<HTMLElement>) {
    const target = e.target as HTMLElement;
    if (target.closest("button, a")) return;
    const room = e.currentTarget.getBoundingClientRect();
    const pct = (px: number) => Math.min(88, Math.max(12, (px / room.width) * 100));
    const objEl = target.closest<HTMLElement>("[data-obj]");
    const obj = objEl?.dataset.obj as RoomObject | undefined;
    const box = objEl?.getBoundingClientRect();

    if (obj === "cafe" || obj === "library" || obj === "libguide" || obj === "cafeguide" || obj === "cyber" || obj === "pizza" || obj === "comics" || obj === "music") {
      onOpen?.(obj);
      return;
    }
    if (obj === "seat" && box && seat && pose.type !== "sit") {
      // 작은 가구(책상 하나)는 그 가운데, 넓은 가구(강당 의자 줄)는 누른 자리에 앉는다
      const cx = box.width < room.width * 0.45 ? box.left + box.width / 2 : e.clientX;
      const x = pct(cx - room.left);
      // 다른 사람이 이미 앉은 자리는 비워 둔다 (여럿이 동시에 다른 자리에 앉는다)
      if (taken("sit", x)) {
        onSay?.("이미 다른 분이 앉아 있어요");
        return;
      }
      setPose({ type: "sit", x });
      return;
    }
    if (obj === "bed" && box && pose.type !== "lie") {
      const cx = box.left + box.width / 2 - room.left;
      if (taken("lie", (cx / room.width) * 100)) {
        onSay?.("이미 다른 분이 누워 있어요");
        return;
      }
      const cy = box.top + box.height / 2 - room.top;
      setPose({
        type: "lie",
        x: (cx / room.width) * 100,
        y: ((room.height - cy - 28) / room.height) * 100,
        bottomPx: room.height - cy - 28,
        // 이불: 베개 쪽(왼쪽)을 빼고 덮는다
        blanket: { left: box.left - room.left + 34, top: box.top - room.top + 4, width: box.width - 38, height: box.height - 8 },
      });
      onSay?.("쿨쿨… zZ");
      return;
    }
    if (obj === "plant" && box) {
      setPose({ type: "stand", x: pct(box.right - room.left + 14), y: 8 });
      const next = water + 1;
      setWater(next);
      setPlantWater(next);
      setDrops(true);
      onSay?.(next >= PLANT_MAX ? "화분이 활짝 자랐어요!" : "물을 줬어요!");
      return;
    }

    // 바닥(아래 45%) 안에서만 걷는다. 앉거나 누워 있었으면 일어난다
    const x = pct(e.clientX - room.left);
    const y = Math.min(38, Math.max(4, ((room.bottom - e.clientY) / room.height) * 100 - 8));
    setPose({ type: "stand", x, y });
  }

  const meStyle: CSSProperties =
    pose.type === "stand"
      ? { left: `${pose.x}%`, bottom: `${pose.y}%` }
      : pose.type === "sit"
        ? { left: `${pose.x}%`, bottom: `${seat?.y ?? 20}%` }
        : { left: `${pose.x}%`, bottom: pose.bottomPx };
  const growth = 1 + Math.min(water, PLANT_MAX) * 0.08;

  return (
    <div className={`${styles.roomBox} ${viewer ? styles.viewerBox : ""}`}>
    <section
      className={`${styles.room} ${styles[kind]} ${viewer ? styles.viewer : ""}`}
      aria-label={label}
      onClick={viewer ? undefined : onTap}
    >
      <div className={styles.wall}>
        {wallItems(kind, note)}
        {kind === "comics" ? (
          <div className={styles.jukebox} data-obj="music">
            {music ? (
              <div className={styles.musicNotes} aria-hidden="true">
                <span>♪</span>
                <span>♫</span>
                <span>♪</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className={styles.floor} style={{ "--plant-scale": growth } as CSSProperties}>
        {floorItems(kind)}
        {drops ? <div className={styles.drops} aria-hidden="true" /> : null}
      </div>
      {(floaters ?? []).map((f) => (
        <span key={f.id} className={styles.floater} style={{ left: `${f.x}%` }} aria-hidden="true">
          {f.emoji}
        </span>
      ))}
      {cat ? (
        <button
          type="button"
          className={styles.cat}
          style={{ left: `${cat.x}%`, bottom: `${cat.y}%` }}
          aria-label="숨은 고양이"
          onClick={(e) => {
            e.stopPropagation();
            if (viewer) return;
            setPose({ type: "stand", x: Math.min(88, Math.max(12, cat.x)), y: Math.max(4, cat.y - 4) });
            onCat?.();
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={CAT_DATA_URI} alt="" width={40} height={35} />
        </button>
      ) : null}
      {(others ?? []).map((o) => (
        <div
          key={o.id}
          className={`${styles.me} ${styles.other} ${o.pose === "lie" ? styles.lying : ""}`}
          style={{ left: `${o.x}%`, bottom: `${o.y}%` }}
        >
          {o.node}
          {o.pose === "sit" && seat ? <div className={styles[`${seat.seat}Front`]} aria-hidden="true" /> : null}
        </div>
      ))}
      {viewer ? null : (
      <div className={`${styles.me} ${pose.type === "lie" ? styles.lying : ""}`} style={meStyle}>
        {children}
        {pose.type === "sit" && seat ? <div className={styles[`${seat.seat}Front`]} aria-hidden="true" /> : null}
      </div>
      )}
      {!viewer && pose.type === "lie" ? (
        <div
          className={styles.blanket}
          style={{ left: pose.blanket.left, top: pose.blanket.top, width: pose.blanket.width, height: pose.blanket.height }}
          aria-hidden="true"
        />
      ) : null}
    </section>
    </div>
  );
}

/** 한국 시간의 시·분·초 */
function seoulNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: get("hour"), m: get("minute"), s: get("second") };
}

/** 벽시계: 한국 시간으로 바늘이 실제로 움직인다 (1초마다) */
function WallClock() {
  const [now, setNow] = useState<{ h: number; m: number; s: number } | null>(null);
  useEffect(() => {
    const tick = () => setNow(seoulNow());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  const label = now ? `지금 ${now.h}시 ${now.m}분` : "벽시계";
  return (
    <div className={styles.clock} role="img" aria-label={label} title={label}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={styles.clockTick} style={{ transform: `rotate(${i * 90}deg)` }} />
      ))}
      {now ? (
        <>
          <span className={styles.hourHand} style={{ transform: `rotate(${(now.h % 12) * 30 + now.m * 0.5}deg)` }} />
          <span className={styles.minuteHand} style={{ transform: `rotate(${now.m * 6 + now.s * 0.1}deg)` }} />
          <span className={styles.secondHand} style={{ transform: `rotate(${now.s * 6}deg)` }} />
        </>
      ) : null}
      <span className={styles.clockPin} />
    </div>
  );
}

/** 물을 이만큼 주면 다 자란다 */
const PLANT_MAX = 6;

function wallItems(kind: RoomKind, note?: string) {
  switch (kind) {
    case "home":
      return (
        <>
          <div className={styles.window} />
          <div className={styles.shelf} />
        </>
      );
    case "meeting":
      return (
        <>
          <div className={styles.whiteboard}>{note ? <span className={styles.note}>{note}</span> : null}</div>
          <WallClock />
        </>
      );
    case "cafe":
      return (
        <>
          <div className={styles.libShelf} data-obj="library" />
          <div className={styles.libSign} data-obj="libguide">
            라이브러리
            <br />
            이용 방법
          </div>
          <div className={styles.menuBoard} data-obj="cafe">
            CAFE
          </div>
          <div className={`${styles.libSign} ${styles.cafeSign}`} data-obj="cafeguide">
            카페
            <br />
            이용 방법
          </div>
        </>
      );
    case "lodging":
      return (
        <>
          <div className={styles.window} />
          <div className={styles.frame} />
        </>
      );
    case "classroom":
      return (
        <>
          <div className={`${styles.board} ${note ? styles.boardNote : ""}`}>{note || "교육장"}</div>
          <WallClock />
        </>
      );
    case "hall":
      return (
        <div className={styles.stage}>
          <div className={styles.curtainL} />
          <div className={styles.curtainR} />
          {note ? <div className={styles.banner}>{note}</div> : null}
        </div>
      );
    case "comics":
      return (
        <>
          <div className={styles.bookshelf} data-obj="comics" />
          <div className={styles.pizzaBoard} data-obj="pizza">
            PIZZA
          </div>
        </>
      );
  }
}

function floorItems(kind: RoomKind) {
  switch (kind) {
    case "home":
      return (
        <>
          <div className={styles.rug} />
          <div className={styles.bed} data-obj="bed" />
          <div className={`${styles.desk} ${styles.homeDesk}`} data-obj="seat" />
          <div className={styles.laptop} data-obj="cyber" aria-label="사이버 연수원 노트북" />
          <div className={`${styles.plant} ${styles.homePlant}`} data-obj="plant" />
        </>
      );
    case "meeting":
      return (
        <div className={styles.deskRow}>
          <div className={styles.desk} data-obj="seat" />
          <div className={styles.desk} data-obj="seat" />
          <div className={styles.desk} data-obj="seat" />
        </div>
      );
    case "cafe":
      return (
        <>
          <div className={styles.counter} data-obj="cafe" />
          <div className={styles.roundTable} />
          <div className={styles.cafeChairs}>
            <div className={styles.cafeChair} data-obj="seat" />
            <div className={styles.cafeChair} data-obj="seat" />
            <div className={styles.cafeChair} data-obj="seat" />
          </div>
          <div className={`${styles.plant} ${styles.homePlant}`} data-obj="plant" />
        </>
      );
    case "lodging":
      return (
        <>
          <div className={styles.bed} data-obj="bed" />
          <div className={`${styles.bed} ${styles.bedLeft}`} data-obj="bed" />
        </>
      );
    case "classroom":
      return (
        <div className={styles.deskRow}>
          <div className={styles.desk} data-obj="seat" />
          <div className={styles.desk} data-obj="seat" />
          <div className={styles.desk} data-obj="seat" />
        </div>
      );
    case "hall":
      return <div className={styles.seats} data-obj="seat" />;
    case "comics":
      return (
        <>
          <div className={`${styles.cafeTable} ${styles.cafeTableA}`} data-obj="seat" />
          <div className={`${styles.cafeTable} ${styles.cafeTableB}`} data-obj="seat" />
          <div className={styles.pizzaCounter} data-obj="pizza" />
        </>
      );
  }
}
