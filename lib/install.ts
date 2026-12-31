"use client";

import { isIos } from "@/lib/push-client";

// 홈 화면에 추가하기. 안드로이드 크롬 등은 브라우저가 주는 설치 창을 바로 띄울 수 있고,
// 아이폰은 그런 기능이 없어서 하는 방법을 보여 준다.

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let saved: InstallPrompt | null = null;

/** 설치 창 신호는 첫 화면에서 한 번만 오므로 앱을 열 때부터 받아 둔다 */
export function watchInstallPrompt(): () => void {
  const onPrompt = (e: Event) => {
    e.preventDefault();
    saved = e as InstallPrompt;
  };
  const onDone = () => {
    saved = null;
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onDone);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onDone);
  };
}

/** 설치 창을 띄운다. 띄울 수 없으면 "none" */
export async function askInstall(): Promise<"accepted" | "dismissed" | "none"> {
  const p = saved;
  if (!p) return "none";
  saved = null; // 한 번 띄운 창은 다시 못 쓴다
  try {
    await p.prompt();
    return (await p.userChoice).outcome;
  } catch {
    return "none";
  }
}

export type InstallGuide = "kakao" | "ios" | "android" | "pc";

/** 이 기기에 맞는 안내 */
export function installGuide(): InstallGuide {
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (isIos()) return "ios";
  return /Android/i.test(ua) ? "android" : "pc";
}
