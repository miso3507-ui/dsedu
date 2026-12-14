"use client";

import { BGM_SONGS, findBgm, playBgm, stopBgm } from "@/lib/music";
import { saveBgm } from "@/lib/storage";
import styles from "./CafeLibrary.module.css";

type Props = { playing: string | null; onChange: (id: string | null) => void };

/** 마을 배경음악: 직접 지은 곡 3개 중 하나를 틀고 끈다. 고른 곡은 이 기기에 기억한다 */
export default function BgmBox({ playing, onChange }: Props) {
  return (
    <div className={styles.wrap}>
      <ul className={styles.items}>
        {BGM_SONGS.map((s) => (
          <li key={s.id} className={styles.item}>
            <span className={styles.noteIcon} aria-hidden="true">
              ♪
            </span>
            <span className={styles.name}>{s.name}</span>
            {playing === s.id ? (
              <button
                type="button"
                className="btn btnLight btnSmall"
                onClick={() => {
                  stopBgm();
                  saveBgm(null);
                  onChange(null);
                }}
              >
                끄기
              </button>
            ) : (
              <button
                type="button"
                className="btn btnSmall"
                onClick={() => {
                  const song = findBgm(s.id);
                  if (!song) return;
                  playBgm(song);
                  saveBgm(s.id);
                  onChange(s.id);
                }}
              >
                틀기
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className={styles.note}>내 휴대폰에서만 들려요. 건물에 들어가거나 전축을 틀면 잠시 멈춰요</p>
    </div>
  );
}
