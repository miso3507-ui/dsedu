"use client";

import { useEffect, useState } from "react";
import type { RoomNotes } from "@/lib/room-notes";

/** 칠판 한마디를 불러온다. 1분마다 다시 읽어서 관리자가 고친 글이 곧 보인다 */
export function useRoomNotes(): RoomNotes {
  const [notes, setNotes] = useState<RoomNotes>({});
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/notes", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { notes?: RoomNotes } | null) => {
          if (alive && j?.notes) setNotes(j.notes);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return notes;
}
