"use client";

import { useCallback, useEffect, useState } from "react";
import { PER_FLOWER, POT_FLOWERS, gardenView, waterMessage } from "@/lib/garden";
import { kstDateKey } from "@/lib/date";
import { getGardenDay, getVoterId, saveGardenDay } from "@/lib/storage";
import styles from "./GardenSheet.module.css";

const SPOTS: [number, number][] = [
  [130, 70], [95, 82], [165, 82], [112, 50], [150, 50], [78, 60], [182, 60], [130, 32],
];
const COLORS = ["#F28DB2", "#FFD45C", "#B79CF2", "#FF9A76", "#8EC8F2"];

/** 모두의 화분: 다 같이 물을 주면 10번마다 꽃이 한 송이 핀다 */
export default function GardenSheet({ onWaters }: { onWaters?: (waters: number) => void }) {
  const [waters, setWaters] = useState<number | null>(null);
  const [today] = useState(() => kstDateKey(new Date()));
  const [gave, setGave] = useState(() => getGardenDay() === today);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/garden", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const j = (await res.json()) as { waters: number };
      setWaters(j.waters);
      onWaters?.(j.waters);
    } catch {
      setError("화분을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요");
    }
  }, [onWaters]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function water() {
    if (busy || gave) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/garden", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voter: getVoterId() }),
      });
      const j = (await res.json().catch(() => ({}))) as { waters?: number; added?: boolean; error?: string };
      if (!res.ok || typeof j.waters !== "number") {
        setError(j.error && j.error !== "server" && j.error !== "bad" ? j.error : "물을 주지 못했어요. 잠시 뒤 다시 해 주세요");
        return;
      }
      setWaters(j.waters);
      onWaters?.(j.waters);
      saveGardenDay(today);
      setGave(true);
      setMsg(j.added ? waterMessage(j.waters) : "오늘은 벌써 물을 줬어요. 내일 또 와 주세요");
    } catch {
      setError("물을 주지 못했어요. 인터넷 연결을 확인해 주세요");
    } finally {
      setBusy(false);
    }
  }

  if (waters === null)
    return <p className={styles.meta}>{error ?? "화분을 불러오고 있어요"}</p>;

  const v = gardenView(waters);
  return (
    <div className={styles.col}>
      <p className={styles.meta}>
        물을 {PER_FLOWER}번 줄 때마다 꽃이 한 송이 피어요. 한 사람이 하루에 한 번 줄 수 있어요. {POT_FLOWERS}송이가
        피면 완성이에요!
      </p>
      <div className={styles.stage}>
        <svg viewBox="0 0 260 200" className={styles.pot} role="img" aria-label={`꽃 ${v.flowers}송이가 핀 화분`}>
          {v.flowers === 0 && v.drops > 0 ? (
            <g>
              <path d={`M130 112 Q128 ${104 - v.drops * 2} 130 ${98 - v.drops * 2}`} stroke="#4E9A3A" strokeWidth="3" fill="none" />
              <ellipse cx="123" cy={100 - v.drops * 2} rx="7" ry="3.5" fill="#6CBF4E" />
              <ellipse cx="137" cy={100 - v.drops * 2} rx="7" ry="3.5" fill="#6CBF4E" />
            </g>
          ) : null}
          {SPOTS.slice(0, v.flowers).map(([x, y], i) => (
            <g key={i}>
              <line x1={x} y1={y + 8} x2={130 + (x - 130) * 0.3} y2={112} stroke="#4E9A3A" strokeWidth="3" />
              {[0, 1, 2, 3, 4].map((k) => {
                const a = (k * Math.PI * 2) / 5;
                return <circle key={k} cx={x + Math.cos(a) * 8} cy={y + Math.sin(a) * 8} r="7" fill={COLORS[i % COLORS.length]} />;
              })}
              <circle cx={x} cy={y} r="5" fill="#FFE28A" />
            </g>
          ))}
          <path d="M70 120 L190 120 L175 185 L85 185 Z" fill="#D98B5F" />
          <rect x="62" y="110" width="136" height="16" rx="6" fill="#C2744A" />
          <ellipse cx="130" cy="112" rx="62" ry="5" fill="#7A5236" />
        </svg>
      </div>
      <div className={styles.dots} aria-label={`다음 꽃까지 ${v.left}번 남았어요`}>
        {Array.from({ length: PER_FLOWER }, (_, i) => (
          <span key={i} className={i < v.drops ? styles.dotOn : styles.dot} />
        ))}
      </div>
      <p className={styles.stat}>
        다음 꽃까지 <b>{v.left}번</b> · 핀 꽃 <b>{v.flowers}송이</b>
        {v.done > 0 ? ` · 완성한 화분 ${v.done}개` : ""}
      </p>
      {msg ? <p className={styles.bubble}>{msg}</p> : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <button type="button" className="btn" disabled={busy || gave} onClick={water}>
        {gave ? "오늘은 물을 줬어요. 내일 또 와 주세요" : busy ? "물 주는 중…" : "💧 물 주기"}
      </button>
    </div>
  );
}
