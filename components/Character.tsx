import styles from "./Character.module.css";

type Props = {
  nickname: string;
  color?: string;
  bubble?: string | null;
  size?: number;
};

// 둥근 머리의 단순한 2등신 캐릭터. 직접 그린 SVG.
export default function Character({ nickname, color = "#F29E4C", bubble, size = 56 }: Props) {
  return (
    <div className={styles.wrap} style={{ width: size * 1.6 }}>
      {bubble ? <div className={styles.bubble}>{bubble}</div> : null}
      <svg width={size} height={size * 1.15} viewBox="0 0 40 46" aria-hidden="true">
        <ellipse cx="20" cy="44" rx="11" ry="2.5" fill="rgba(74,63,53,0.18)" />
        <rect x="13" y="36" width="5" height="7" rx="2.5" fill="#6B5444" />
        <rect x="22" y="36" width="5" height="7" rx="2.5" fill="#6B5444" />
        <rect x="9" y="26" width="22" height="14" rx="7" fill={color} />
        <circle cx="20" cy="16" r="14" fill="#FFE3C4" />
        <path d="M6 15 A14 14 0 0 1 34 15 Q27 8 20 10 Q13 8 6 15 Z" fill="#7A5638" />
        <circle cx="15" cy="18" r="1.8" fill="#4A3F35" />
        <circle cx="25" cy="18" r="1.8" fill="#4A3F35" />
        <circle cx="12" cy="22" r="2" fill="#F7B3A8" />
        <circle cx="28" cy="22" r="2" fill="#F7B3A8" />
        <path d="M17.5 23 Q20 25 22.5 23" stroke="#4A3F35" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      </svg>
      <div className={styles.name}>{nickname}</div>
    </div>
  );
}
