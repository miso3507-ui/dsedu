"use client";

// 편지 잠금: 휴대폰에서 AES-GCM으로 잠근 글자만 서버로 보낸다.
// 여는 열쇠는 쓴 기기(localStorage)에만 남아서, 서버·관리자·DB에서는 내용을 볼 수 없다.
const PREFIX = "v1.";

const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const fromB64 = (b64: string) => {
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

/** 편지를 잠근다: 서버에 보낼 잠긴 글자와 기기에 남길 열쇠 */
export async function sealLetter(text: string): Promise<{ sealed: string; key: string }> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  const raw = await crypto.subtle.exportKey("raw", key);
  return { sealed: `${PREFIX}${toB64(iv)}.${toB64(ct)}`, key: toB64(raw) };
}

/** 잠긴 편지를 연다. 잠기지 않은 예전 편지는 그대로 돌려준다. 열쇠가 없거나 틀리면 null */
export async function openLetter(body: string, key: string | undefined): Promise<string | null> {
  if (!body.startsWith(PREFIX)) return body;
  if (!key) return null;
  try {
    const [iv, ct] = body.slice(PREFIX.length).split(".");
    const k = await crypto.subtle.importKey("raw", fromB64(key), "AES-GCM", false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, k, fromB64(ct));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
