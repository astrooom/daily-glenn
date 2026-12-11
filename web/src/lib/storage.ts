import { useCallback, useSyncExternalStore } from "react";

/** Tiny localStorage-backed store with cross-tab sync. No accounts in the prototype. */
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") window.addEventListener("storage", emit);

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

const snapshots = new Map<string, { raw: string | null; value: unknown }>();
function snapshot<T>(key: string, fallback: T): T {
  const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(key);
  const prev = snapshots.get(key);
  if (prev && prev.raw === raw) return prev.value as T;
  const value = raw === null ? fallback : read(key, fallback);
  snapshots.set(key, { raw, value });
  return value;
}

export function writeStored<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
  emit();
}

export function useStored<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void] {
  const value = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => snapshot(key, fallback),
    () => fallback,
  );
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(snapshot(key, fallback)) : v;
      writeStored(key, next);
    },
    // fallback is a constant per call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set];
}

export const KEYS = {
  settings: "dg.settings.v1",
  prefs: "dg.prefs.v1",
  onboarded: "dg.onboarded.v1",
  read: (date: string) => `dg.read.v1.${date}`,
} as const;
