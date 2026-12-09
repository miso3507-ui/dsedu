// 환경 변수를 읽을 때 앞에 붙은 BOM(﻿)과 공백을 지운다.
export function readEnv(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const cleaned = value.replace(/^﻿/, "").trim();
  return cleaned === "" ? undefined : cleaned;
}

export function requireEnv(name: string, value: string | undefined): string {
  const cleaned = readEnv(value);
  if (!cleaned) {
    throw new Error(`환경 변수 ${name}가 비어 있어요. .env.local을 확인해 주세요.`);
  }
  return cleaned;
}
