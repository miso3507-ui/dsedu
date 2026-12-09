"use client";

import { useEffect } from "react";

// 홈 화면 앱(PWA)과 앱 알림에 필요한 Service Worker를 등록한다.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => console.error("[sw]", err));
  }, []);
  return null;
}
