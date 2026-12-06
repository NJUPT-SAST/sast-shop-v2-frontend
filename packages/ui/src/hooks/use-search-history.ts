"use client";

import { useCallback, useSyncExternalStore } from "react";

const EMPTY_HISTORY: readonly string[] = Object.freeze([]);
const snapshotCache = new Map<
  string,
  { raw: string | null; parsed: readonly string[] }
>();
const listenersByKey = new Map<string, Set<() => void>>();

function getServerSnapshot(): readonly string[] {
  return EMPTY_HISTORY;
}

function getSnapshot(storageKey: string): readonly string[] {
  if (typeof window === "undefined") return EMPTY_HISTORY;

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey);
  } catch {
    return EMPTY_HISTORY;
  }

  const cached = snapshotCache.get(storageKey);
  if (cached && cached.raw === raw) {
    return cached.parsed;
  }

  if (raw === null) {
    snapshotCache.set(storageKey, { raw: null, parsed: EMPTY_HISTORY });
    return EMPTY_HISTORY;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const normalized = parsed.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      );
      const next =
        normalized.length > 0 ? Object.freeze(normalized) : EMPTY_HISTORY;
      snapshotCache.set(storageKey, { raw, parsed: next });
      return next;
    }
  } catch {
    // Ignore corrupt JSON in localStorage
  }

  snapshotCache.set(storageKey, { raw, parsed: EMPTY_HISTORY });
  return EMPTY_HISTORY;
}

function notify(storageKey: string) {
  const listeners = listenersByKey.get(storageKey);
  if (!listeners) return;
  for (const listener of listeners) {
    listener();
  }
}

function subscribeToKey(storageKey: string, listener: () => void) {
  let listeners = listenersByKey.get(storageKey);
  if (!listeners) {
    listeners = new Set();
    listenersByKey.set(storageKey, listeners);
  }
  listeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey) {
      listener();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      listenersByKey.delete(storageKey);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function persistHistory(storageKey: string, items: readonly string[]) {
  if (typeof window === "undefined") return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(items));
    }
  } catch {
    // Ignore private-mode / quota localStorage failures
  }
  notify(storageKey);
}

export function useSearchHistory(storageKey: string, maxItems = 10) {
  const subscribe = useCallback(
    (listener: () => void) => subscribeToKey(storageKey, listener),
    [storageKey],
  );
  const readSnapshot = useCallback(() => getSnapshot(storageKey), [storageKey]);

  const history = useSyncExternalStore(
    subscribe,
    readSnapshot,
    getServerSnapshot,
  );

  const addHistory = useCallback(
    (term: string) => {
      const trimmed = term.trim();
      if (!trimmed) return;
      const limit = Math.max(0, maxItems);
      if (limit === 0) return;

      const current = getSnapshot(storageKey);
      const lower = trimmed.toLowerCase();
      const next = [
        trimmed,
        ...current.filter((item) => item.toLowerCase() !== lower),
      ].slice(0, limit);
      persistHistory(storageKey, next);
    },
    [maxItems, storageKey],
  );

  const removeHistory = useCallback(
    (term: string) => {
      const current = getSnapshot(storageKey);
      const next = current.filter((item) => item !== term);
      if (next.length === current.length) return;
      persistHistory(storageKey, next);
    },
    [storageKey],
  );

  const clearHistory = useCallback(() => {
    persistHistory(storageKey, EMPTY_HISTORY);
  }, [storageKey]);

  return {
    history,
    addHistory,
    removeHistory,
    clearHistory,
  };
}
