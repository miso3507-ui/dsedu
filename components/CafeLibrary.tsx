"use client";

import styles from "./CafeLibrary.module.css";

// 본사 5층 놀이: 커피 주문, 책 빌리기 흉내. 서버·DB에 저장하지 않는다.

export type Held = { kind: "cup"; color: string } | { kind: "book"; color: string };

const MENU = [
  { name: "아메리카노", color: "#6B4A35" },
  { name: "카페라테", color: "#C9A27E" },
  { name: "유자차", color: "#F2B33D" },
  { name: "딸기라테", color: "#F08FA8" },
];

const BOOKS = [
  { name: "마음을 여는 대화", color: "#5B8FD6" },
  { name: "함께 일하는 법", color: "#4FA36B" },
  { name: "작은 습관의 힘", color: "#E88AA6" },
  { name: "숲속 마을 그림책", color: "#E8B931" },
];

type Props = { onPick: (held: Held, message: string) => void };

export default function CafeLibrary({ onPick }: Props) {
  return (
    <div className={styles.wrap}>
      <section className={styles.box}>
        <h2 className={styles.heading}>카페</h2>
        <ul className={styles.items}>
          {MENU.map((m) => (
            <li key={m.name} className={styles.item}>
              <HeldIcon held={{ kind: "cup", color: m.color }} />
              <span className={styles.name}>{m.name}</span>
              <button
                type="button"
                className="btn btnSmall"
                onClick={() => onPick({ kind: "cup", color: m.color }, `${m.name} 나왔어요!`)}
              >
                주문하기
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.box}>
        <h2 className={styles.heading}>The Library</h2>
        <ul className={styles.items}>
          {BOOKS.map((b) => (
            <li key={b.name} className={styles.item}>
              <HeldIcon held={{ kind: "book", color: b.color }} />
              <span className={styles.name}>{b.name}</span>
              <button
                type="button"
                className="btn btnLight btnSmall"
                onClick={() => onPick({ kind: "book", color: b.color }, "책을 빌렸어요!")}
              >
                빌리기
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className={styles.note}>놀이용이라 실제 주문·대여는 되지 않아요</p>
    </div>
  );
}

/** 손에 든 컵·책 (CSS로 그림) */
export function HeldIcon({ held }: { held: Held }) {
  if (held.kind === "cup") {
    return (
      <span className={styles.cup} aria-hidden="true">
        <span className={styles.drink} style={{ background: held.color }} />
      </span>
    );
  }
  return <span className={styles.book} style={{ background: held.color }} aria-hidden="true" />;
}
