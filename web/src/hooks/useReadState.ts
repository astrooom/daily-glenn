import { useCallback } from "react";
import { KEYS, useStored } from "../lib/storage";

/** Read state per edition: a story counts as read when you move past it or open it (DECISIONS D-010). */
export function useReadState(date: string | undefined) {
  const [ids, setIds] = useStored<string[]>(KEYS.read(date ?? "none"), []);
  const markRead = useCallback(
    (id: string) => setIds((prev) => (prev.includes(id) ? prev : [...prev, id])),
    [setIds],
  );
  return { read: new Set(ids), markRead };
}
