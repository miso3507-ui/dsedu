"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import type { RoomKind } from "@/lib/buildings";
import styles from "./RoomScene.module.css";

// 건물 안 방 그림. 층마다 가구만 다르다. (CSS로 직접 그림)
// 바닥을 누르면 캐릭터가 그 자리로 걸어간다.

export type Seat = "desk" | "chair" | "bench";

/** 방마다 앉는 자리 (left %, bottom %) */
export const SEATS: Partial<Record<RoomKind, { seat: Seat; x: number; y: number }>> = {
  meeting: { seat: "desk", x: 50, y: 24 },
  classroom: { seat: "desk", x: 32, y: 24 },
  hall: { seat: "chair", x: 50, y: 12 },
  cafe: { seat: "bench", x: 50, y: 14 },
};

type Pos = { x: number; y: number };

/** 눌러서 쓰는 가구 */
export type RoomObject = "seat" | "cafe" | "library";

type Props = {
  kind: RoomKind;
  label: string;
  children?: ReactNode;
  /** 앉아 있으면 그 방의 자리로 옮기고 책상·의자 앞판을 캐릭터 앞에 그린다 */
  seated?: boolean;
  /** 앉아 있을 때 바닥을 누르면 일어난다 */
  onStand?: () => void;
  /** 책상·의자·벤치, 카페 카운터, 책장을 눌렀을 때 */
  onObject?: (obj: RoomObject) => void;
  /** 방 위쪽에 띄우는 짧은 안내 */
  hint?: string;
};

export default function RoomScene({ kind, label, children, seated, onStand, onObject, hint }: Props) {
  const [pos, setPos] = useState<Pos>({ x: 50, y: 10 });
  const seat = seated ? SEATS[kind] : undefined;
  const shown = seat ?? pos;

  function onTap(e: MouseEvent<HTMLElement>) {
    const target = e.target as HTMLElement;
    if (target.closest("button, a")) return;
    const obj = target.closest<HTMLElement>("[data-obj]")?.dataset.obj as RoomObject | undefined;
    if (obj === "cafe" || obj === "library") {
      onObject?.(obj);
      return;
    }
    if (obj === "seat" && !seat) {
      onObject?.("seat");
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(88, Math.max(12, ((e.clientX - r.left) / r.width) * 100));
    // 바닥(아래 45%) 안에서만 걷는다
    const y = Math.min(38, Math.max(4, ((r.bottom - e.clientY) / r.height) * 100 - 8));
    if (seat) onStand?.();
    setPos({ x, y });
  }

  return (
    <section className={`${styles.room} ${styles[kind]}`} aria-label={label} onClick={onTap}>
      <div className={styles.wall}>{wallItems(kind)}</div>
      <div className={styles.floor}>{floorItems(kind)}</div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      <div className={styles.me} style={{ left: `${shown.x}%`, bottom: `${shown.y}%` }}>
        {children}
        {seat ? <div className={styles[`${seat.seat}Front`]} aria-hidden="true" /> : null}
      </div>
    </section>
  );
}
function wallItems(kind: RoomKind) {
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
          <div className={styles.whiteboard} />
          <div className={styles.clock} />
        </>
      );
    case "cafe":
      return (
        <>
          <div className={styles.bookshelf} data-obj="library" />
          <div className={styles.menuBoard} data-obj="cafe">CAFE</div>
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
      return <div className={styles.board}>교육장</div>;
    case "hall":
      return (
        <div className={styles.stage}>
          <div className={styles.curtainL} />
          <div className={styles.curtainR} />
        </div>
      );
    case "comics":
      return (
        <>
          <div className={styles.bookshelf} />
          <div className={`${styles.bookshelf} ${styles.bookshelfRight}`} />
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
          <div className={styles.bed} />
          <div className={styles.plant} />
        </>
      );
    case "meeting":
      return (
        <>
          <div className={styles.longTable} data-obj="seat" />
          <div className={styles.plant} />
        </>
      );
    case "cafe":
      return (
        <>
          <div className={styles.counter} data-obj="cafe" />
          <div className={styles.roundTable} />
          <div className={styles.cafeBench} data-obj="seat" />
          <div className={styles.plant} />
        </>
      );
    case "lodging":
      return (
        <>
          <div className={styles.bed} />
          <div className={`${styles.bed} ${styles.bedLeft}`} />
        </>
      );
    case "classroom":
      return (
        <>
          <div className={styles.desks} data-obj="seat" />
          <div className={styles.plant} />
        </>
      );
    case "hall":
      return <div className={styles.seats} data-obj="seat" />;
    case "comics":
      return (
        <>
          <div className={styles.rug} />
          <div className={styles.beanbag} />
        </>
      );
  }
}
