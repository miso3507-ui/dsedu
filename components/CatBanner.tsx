"use client";

import type { CatGame } from "@/lib/cat";
import styles from "./CatBanner.module.css";

/** 화면 위 고양이 찾기 띠: 놀이 중이면 힌트, 찾았으면 찾은 사람 */
export default function CatBanner({ game, me, top }: { game: CatGame | null; me?: string; top?: number }) {
  if (!game) return null;
  const text =
    game.status === "playing"
      ? `🐱 고양이 찾기 중! ${game.hint ? `힌트: ${game.hint}` : "어딘가에 숨었어요"}`
      : game.winner === me
        ? "🎉 내가 고양이를 찾았어요!"
        : `🎉 ${game.winner}님이 고양이를 찾았어요!`;
  return (
    <div key={`${game.round}-${game.status}`} className={`bubble ${styles.banner}`} style={top ? { top } : undefined} role="status">
      {text}
    </div>
  );
}
