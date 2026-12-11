import { useCallback, useEffect } from "react";
import { KEYS, useStored } from "../lib/storage";

/** Read state per edition: a story counts as read after ≥2 s as the active card, or when opened (SPEC 7.4). */
export function useReadState(date: string | undefined) {
  const [ids, setIds] = useStored<string[]>(KEYS.read(date ?? "none"), []);
  const markRead = useCallback(
    (id: string) => setIds((prev) => (prev.includes(id) ? prev : [...prev, id])),
    [setIds],
  );
  return { read: new Set(ids), markRead };
}

export function useMarkReadAfter(id: string | undefined, markRead: (id: string) => void, ms = 2000) {
  useEffect(() => {
    if (!id) return;
    const timer = window.setTimeout(() => markRead(id), ms);
    return () => window.clearTimeout(timer);
  }, [id, markRead, ms]);
}
