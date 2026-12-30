"use client";

import { COMPANY_SONGS, SONGS, playFile, playSong, stopMusic } from "@/lib/music";
import styles from "./CafeLibrary.module.css";

type Props = { playing: string | null; onChange: (id: string | null, message: string | null) => void };

/** 연수원 1층 전축: 회사 노래나 직접 지은 곡 중 하나를 틀고 멈춘다 */
export default function MusicBox({ playing, onChange }: Props) {
  return (
    <div className={styles.wrap}>
      <ul className={styles.items}>
        {[...COMPANY_SONGS, ...SONGS].map((s) => (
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
                  stopMusic();
                  onChange(null, null);
                }}
              >
                멈추기
              </button>
            ) : (
              <button
                type="button"
                className="btn btnSmall"
                onClick={() => {
                  if ("src" in s) playFile(s, () => onChange(null, "노래를 틀지 못했어요. 다시 눌러 주세요"));
                  else playSong(s);
                  onChange(s.id, `♪ ${s.name} 틀었어요`);
                }}
              >
                듣기
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className={styles.note}>내 휴대폰에서만 들려요. 소리를 켜 주세요</p>
    </div>
  );
}
