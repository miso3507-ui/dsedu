import type { Avatar } from "@/lib/storage";

// 캐릭터 그림 (직접 그린 SVG). 마을(Phaser)과 건물 안(img) 모두 이 그림을 쓴다.
// 성별 구분 없이 옷 색 8가지 × 머리 모양 4가지.

export const SHIRT_COLORS = [
  "#F29E4C", // 주황
  "#5B8FD6", // 파랑
  "#4FA36B", // 초록
  "#E88AA6", // 분홍
  "#9B7FD1", // 보라
  "#E8B931", // 노랑
  "#D9604C", // 빨강
  "#3FB0AC", // 청록
];

const HAIR = "#7A5638";

const HAIR_SHAPES = [
  // 0 짧은 머리
  `<path d="M6 15 A14 14 0 0 1 34 15 Q27 8 20 10 Q13 8 6 15 Z" fill="${HAIR}"/>`,
  // 1 단발
  `<path d="M6 15 A14 14 0 0 1 34 15 L34 25 Q32 28 30 25 L30 15 Q20 8 10 15 L10 25 Q8 28 6 25 Z" fill="${HAIR}"/>`,
  // 2 올림머리
  `<circle cx="20" cy="3.5" r="5" fill="${HAIR}"/><path d="M6 15 A14 14 0 0 1 34 15 Q27 9 20 10 Q13 9 6 15 Z" fill="${HAIR}"/>`,
  // 3 옆가르마
  `<path d="M6 17 A14 14 0 0 1 34 15 Q31 8 22 9 Q14 10 11 18 Q8 18.5 6 17 Z" fill="${HAIR}"/>`,
];

export function avatarSvg(avatar: Avatar): string {
  const shirt = SHIRT_COLORS[avatar.shirt] ?? SHIRT_COLORS[0];
  const hair = HAIR_SHAPES[avatar.hair] ?? HAIR_SHAPES[0];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="92" viewBox="0 0 40 46">
<ellipse cx="20" cy="44" rx="11" ry="2.5" fill="rgba(74,63,53,0.18)"/>
<rect x="13" y="36" width="5" height="7" rx="2.5" fill="#6B5444"/>
<rect x="22" y="36" width="5" height="7" rx="2.5" fill="#6B5444"/>
<rect x="9" y="26" width="22" height="14" rx="7" fill="${shirt}"/>
<circle cx="20" cy="16" r="14" fill="#FFE3C4"/>
${hair}
<circle cx="15" cy="18" r="1.8" fill="#4A3F35"/>
<circle cx="25" cy="18" r="1.8" fill="#4A3F35"/>
<circle cx="12" cy="22" r="2" fill="#F7B3A8"/>
<circle cx="28" cy="22" r="2" fill="#F7B3A8"/>
<path d="M17.5 23 Q20 25 22.5 23" stroke="#4A3F35" stroke-width="1.3" fill="none" stroke-linecap="round"/>
</svg>`;
}

export function avatarDataUri(avatar: Avatar): string {
  // Phaser는 data URI를 base64로만 읽는다. SVG 글자는 모두 ASCII라 btoa로 충분하다.
  return `data:image/svg+xml;base64,${btoa(avatarSvg(avatar))}`;
}
