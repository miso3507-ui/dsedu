// 마을 하늘: 한국 시간에 따른 밤낮 색과 계절 (눈·크리스마스트리)

export type Sky = {
  /** 마을 위에 덮는 색과 진하기 (0이면 낮) */
  tint: number;
  alpha: number;
  /** 불 켜짐 정도 0~1 */
  night: number;
  /** 눈이 내리는 겨울 (12~2월) */
  snow: boolean;
  /** 크리스마스트리 (12월) */
  xmas: boolean;
};

const NIGHT = 0x1a2350;
const SUNSET = 0xff9a5a;
const DAWN = 0xffb38a;

function mix(a: number, b: number, t: number): number {
  const c = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

const ramp = (h: number, from: number, to: number) => Math.min(1, Math.max(0, (h - from) / (to - from)));

/** 한국 시각(시, 소수)과 달로 하늘을 정한다 */
export function skyFor(hour: number, month: number): Sky {
  const h = ((hour % 24) + 24) % 24;
  let tint = NIGHT;
  let alpha = 0;
  if (h >= 7 && h < 17) alpha = 0;
  else if (h >= 17 && h < 18.5) {
    tint = SUNSET;
    alpha = 0.22 * ramp(h, 17, 18.5);
  } else if (h >= 18.5 && h < 19.5) {
    const t = ramp(h, 18.5, 19.5);
    tint = mix(SUNSET, NIGHT, t);
    alpha = 0.22 + 0.23 * t;
  } else if (h >= 19.5 || h < 5) alpha = 0.45;
  else if (h >= 5 && h < 6) {
    const t = ramp(h, 5, 6);
    tint = mix(NIGHT, DAWN, t);
    alpha = 0.45 - 0.27 * t;
  } else {
    tint = DAWN;
    alpha = 0.18 * (1 - ramp(h, 6, 7));
  }
  const night = h >= 19 || h < 5 ? 1 : h >= 18 && h < 19 ? ramp(h, 18, 19) : h >= 5 && h < 6 ? 1 - ramp(h, 5, 6) : 0;
  return { tint, alpha, night, snow: month === 12 || month <= 2, xmas: month === 12 };
}

const kstParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  hour: "numeric",
  minute: "numeric",
  month: "numeric",
  hourCycle: "h23",
});

/** 지금 한국의 하늘. 개발 화면에서는 ?sky=21&month=12 로 미리 본다 */
export function skyNow(now: Date = new Date()): Sky {
  const parts = Object.fromEntries(kstParts.formatToParts(now).map((p) => [p.type, p.value]));
  let hour = Number(parts.hour) + Number(parts.minute) / 60;
  let month = Number(parts.month);
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search);
    const sky = Number(q.get("sky"));
    const m = Number(q.get("month"));
    if (q.has("sky") && Number.isFinite(sky)) hour = sky;
    if (q.has("month") && m >= 1 && m <= 12) month = m;
  }
  return skyFor(hour, month);
}
