import type { ReactNode } from "react";
import { avatarDataUri } from "@/lib/avatar-svg";
import type { Avatar } from "@/lib/storage";
import styles from "./Character.module.css";

type Props = {
  nickname: string;
  avatar: Avatar;
  bubble?: string | null;
  size?: number;
  /** 손에 든 물건 (5층 커피·책 놀이) */
  held?: ReactNode;
};

// 둥근 머리의 단순한 2등신 캐릭터. 직접 그린 SVG.
export default function Character({ nickname, avatar, bubble, size = 56, held }: Props) {
  return (
    <div className={styles.wrap} style={{ width: size * 1.6 }}>
      {bubble ? <div className={styles.bubble}>{bubble}</div> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={avatarDataUri(avatar)} width={size} height={size * 1.15} alt="" draggable={false} />
      {held ? <div className={styles.held}>{held}</div> : null}
      <div className={styles.name}>{nickname}</div>
    </div>
  );
}
