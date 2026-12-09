import type { ReactNode } from "react";
import type { RoomKind } from "@/lib/buildings";
import styles from "./RoomScene.module.css";

// 건물 안 방 그림. 층마다 가구만 다르다. (CSS로 직접 그림)
export default function RoomScene({ kind, label, children }: { kind: RoomKind; label: string; children?: ReactNode }) {
  return (
    <section className={`${styles.room} ${styles[kind]}`} aria-label={label}>
      <div className={styles.wall}>{wallItems(kind)}</div>
      <div className={styles.floor}>{floorItems(kind)}</div>
      <div className={styles.me}>{children}</div>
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
          <div className={styles.bookshelf} />
          <div className={styles.menuBoard}>CAFE</div>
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
          <div className={styles.longTable} />
          <div className={styles.plant} />
        </>
      );
    case "cafe":
      return (
        <>
          <div className={styles.counter} />
          <div className={styles.roundTable} />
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
          <div className={styles.desks} />
          <div className={styles.plant} />
        </>
      );
    case "hall":
      return <div className={styles.seats} />;
    case "comics":
      return (
        <>
          <div className={styles.rug} />
          <div className={styles.beanbag} />
        </>
      );
  }
}
