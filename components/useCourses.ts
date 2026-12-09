"use client";

import { useCallback, useEffect, useState } from "react";
import type { PublicCourse } from "@/lib/courses";

type State =
  | { status: "loading"; courses: PublicCourse[] }
  | { status: "error"; courses: PublicCourse[] }
  | { status: "ready"; courses: PublicCourse[] };

export function useCourses() {
  const [state, setState] = useState<State>({ status: "loading", courses: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    fetch("/api/courses", { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { courses: PublicCourse[] };
        if (!cancelled) setState({ status: "ready", courses: body.courses });
      })
      .catch(() => {
        if (!cancelled) setState((s) => ({ status: "error", courses: s.courses }));
      })
      .finally(() => clearTimeout(timer));

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState((s) => ({ status: "loading", courses: s.courses }));
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
