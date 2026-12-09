import { avatarDataUri } from "@/lib/avatar-svg";
import type { Avatar } from "@/lib/storage";
import styles from "./Character.module.css";

type Props = {
  nickname: string;
  avatar: Avatar;
  bubble?: string | null;
  size?: number;
};

// 둥근 머리의 단순한 2등신 캐릭터. 직접 그린 SVG.
export default function Character({ nickname, avatar, bubble, size = 56 }: Props) {
  return (
    <div className={styles.wrap} style={{ width: size * 1.6 }}>
      {bubble ? <div className={styles.bubble}>{bubble}</div> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={avatarDataUri(avatar)} width={size} height={size * 1.15} alt="" draggable={false} />
      <div className={styles.name}>{nickname}</div>
    </div>
  );
}
