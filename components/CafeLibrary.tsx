"use client";

import styles from "./CafeLibrary.module.css";

// 본사 5층 놀이: 커피 주문, 책 빌리기 흉내. 서버·DB에 저장하지 않는다.

export type Held = { kind: "cup" | "book" | "pizza"; color: string };

const MENU = [
  { name: "아메리카노", color: "#6B4A35" },
  { name: "카페라테", color: "#C9A27E" },
  { name: "녹차라테", color: "#8DBF5A" },
];

const PIZZAS = [
  { name: "치즈 피자", color: "#F2C94C" },
  { name: "페퍼로니 피자", color: "#D9604C" },
  { name: "고구마 피자", color: "#E8A35B" },
];

// 연수원 1층 그래픽바이대신 만화책. 지어낸 이름이다
const COMICS = [
  { name: "야근 히어로 김대리", color: "#E85D5D" },
  { name: "회의실의 전설", color: "#7B6CD9" },
  { name: "점심 메뉴 대작전", color: "#F2A541" },
  { name: "엑셀 마법사의 하루", color: "#3BA776" },
];

const BOOKS = [
  { name: "마음을 여는 대화", color: "#5B8FD6" },
  { name: "함께 일하는 법", color: "#4FA36B" },
  { name: "작은 습관의 힘", color: "#E88AA6" },
  { name: "숲속 마을 그림책", color: "#E8B931" },
];

type Props = { show: "cafe" | "library" | "pizza" | "comics"; onPick: (held: Held, message: string) => void };

export default function CafeLibrary({ show, onPick }: Props) {
  return (
    <div className={styles.wrap}>
      {show === "cafe" ? (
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
      ) : show === "pizza" ? (
        <ul className={styles.items}>
          {PIZZAS.map((m) => (
            <li key={m.name} className={styles.item}>
              <HeldIcon held={{ kind: "pizza", color: m.color }} />
              <span className={styles.name}>{m.name}</span>
              <button
                type="button"
                className="btn btnSmall"
                onClick={() => onPick({ kind: "pizza", color: m.color }, `${m.name} 나왔어요!`)}
              >
                주문하기
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className={styles.items}>
          {(show === "comics" ? COMICS : BOOKS).map((b) => (
            <li key={b.name} className={styles.item}>
              <HeldIcon held={{ kind: "book", color: b.color }} />
              <span className={styles.name}>{b.name}</span>
              <button
                type="button"
                className="btn btnLight btnSmall"
                onClick={() => onPick({ kind: "book", color: b.color }, show === "comics" ? `${b.name} 빌렸어요!` : "책을 빌렸어요!")}
              >
                빌리기
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>놀이용이라 실제 주문·대여는 되지 않아요</p>
    </div>
  );
}

/** 손에 든 컵·책 (CSS로 그림). reading: 앉아서 책을 펼쳐 읽는 모습 */
export function HeldIcon({ held, reading = false }: { held: Held; reading?: boolean }) {
  if (held.kind === "book" && reading) {
    return (
      <span className={styles.openBook} style={{ borderColor: held.color }} aria-hidden="true">
        <span className={styles.readMark}>📖</span>
      </span>
    );
  }
  if (held.kind === "pizza") {
    return <span className={styles.slice} style={{ borderTopColor: held.color }} aria-hidden="true" />;
  }
  if (held.kind === "cup") {
    return (
      <span className={styles.cup} aria-hidden="true">
        <span className={styles.drink} style={{ background: held.color }} />
      </span>
    );
  }
  return <span className={styles.book} style={{ background: held.color }} aria-hidden="true" />;
}
