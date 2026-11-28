"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  getResourceSnapshot,
  getServerResourceSnapshot,
  loadResource,
  peekResourceSnapshot,
  subscribeResource,
} from "../lib/resource-cache";

const noopSubscribe = () => () => {};

export function useCachedResource<T>({
  cacheKey,
  load,
  staleTime,
  refreshKey,
  invalidateOnWrite = true,
  enabled = true,
}: {
  cacheKey: string;
  load: () => Promise<T>;
  staleTime: number;
  refreshKey?: string | object;
  invalidateOnWrite?: boolean;
  enabled?: boolean;
}) {
  const loader = useRef(load);
  const previous = useRef({ cacheKey, refreshKey });
  useEffect(() => {
    loader.current = load;
  });
  const snapshot = useSyncExternalStore(
    useCallback(
      (listener) =>
        enabled ? subscribeResource(cacheKey, listener) : noopSubscribe(),
      [cacheKey, enabled],
    ),
    useCallback(
      () =>
        enabled
          ? getResourceSnapshot<T>(cacheKey)
          : peekResourceSnapshot<T>(cacheKey),
      [cacheKey, enabled],
    ),
    getServerResourceSnapshot<T>,
  );
  const refresh = useCallback(
    () =>
      enabled
        ? loadResource(
            cacheKey,
            () => loader.current(),
            staleTime,
            true,
            invalidateOnWrite,
          )
        : Promise.resolve(),
    [cacheKey, staleTime, invalidateOnWrite, enabled],
  );

  useEffect(() => {
    if (!enabled) {
      previous.current = { cacheKey, refreshKey };
      return;
    }
    const force =
      previous.current.cacheKey === cacheKey &&
      previous.current.refreshKey !== refreshKey;
    previous.current = { cacheKey, refreshKey };
    void loadResource(
      cacheKey,
      () => loader.current(),
      staleTime,
      force,
      invalidateOnWrite,
    );
  }, [
    cacheKey,
    staleTime,
    refreshKey,
    snapshot.revision,
    invalidateOnWrite,
    enabled,
  ]);

  useEffect(() => {
    if (!enabled) return;
    const revalidate = () => {
      if (document.visibilityState === "visible") {
        void loadResource(
          cacheKey,
          () => loader.current(),
          staleTime,
          false,
          invalidateOnWrite,
        );
      }
    };
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    return () => {
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
    };
  }, [cacheKey, staleTime, invalidateOnWrite, enabled]);

  return {
    ...snapshot,
    loading: enabled ? snapshot.loading : false,
    refresh,
  };
}
