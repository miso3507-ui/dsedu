// 모두의 화분 (연수원 앞 큰길 옆): 모두가 준 물이 한 화분에 쌓인다. 서버·브라우저 같이 쓰는 규칙

/** 물을 이만큼 주면 꽃이 한 송이 핀다 */
export const PER_FLOWER = 10;
/** 한 화분에 피는 꽃 수. 다 피면 완성, 다음 물부터 새 화분 */
export const POT_FLOWERS = 8;

export type GardenView = {
  /** 지금 화분에 핀 꽃 (0~POT_FLOWERS-1) */
  flowers: number;
  /** 다음 꽃까지 준 물 (0~PER_FLOWER-1) */
  drops: number;
  /** 다음 꽃까지 남은 물 */
  left: number;
  /** 지금까지 완성한 화분 수 */
  done: number;
};

export function gardenView(waters: number): GardenView {
  const w = Math.max(0, Math.floor(waters) || 0);
  const perPot = PER_FLOWER * POT_FLOWERS;
  const inPot = w % perPot;
  const drops = inPot % PER_FLOWER;
  return { flowers: Math.floor(inPot / PER_FLOWER), drops, left: PER_FLOWER - drops, done: Math.floor(w / perPot) };
}

/** 방금 준 물로 무슨 일이 생겼는지 (말풍선 글) */
export function waterMessage(waters: number): string {
  const v = gardenView(waters);
  if (v.flowers === 0 && v.drops === 0 && v.done > 0) return `꽃 화분이 완성됐어요! 🎉 ${v.done}번째 화분이에요. 새 씨앗을 심었어요`;
  if (v.drops === 0) return `꽃이 한 송이 피었어요! 🌸`;
  return `고마워요! 쑥쑥 자라요 💧 다음 꽃까지 ${v.left}번 남았어요`;
}
