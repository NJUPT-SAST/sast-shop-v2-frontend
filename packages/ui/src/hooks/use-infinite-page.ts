"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

export interface InfinitePage<T> {
  items: T[];
  currentPage: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
}

export function useInfinitePage<T>({
  initialPage,
  loadPage,
  getKey,
  identity,
}: {
  initialPage: InfinitePage<T>;
  loadPage: (page: number) => Promise<InfinitePage<T>>;
  getKey: (item: T) => string;
  identity: string;
}): {
  items: T[];
  setItems: Dispatch<SetStateAction<T[]>>;
  currentPage: number;
  loadingMore: boolean;
  loadMoreError: boolean;
  hasMore: boolean;
  totalCount: number;
  loadMore: () => Promise<void>;
} {
  const [state, setState] = useState(() =>
    createState(initialPage, identity, getKey),
  );
  const stateRef = useRef(state);
  const loadingSourceRef = useRef<object | null>(null);

  if (state.identity !== identity) {
    setState(createState(initialPage, identity, getKey));
  } else if (state.initialPage !== initialPage) {
    setState(
      state.currentPage > 1 && initialPage.hasMore
        ? mergeRefreshedFirstPage(state, initialPage, getKey)
        : createState(initialPage, identity, getKey),
    );
  }

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const setItems: Dispatch<SetStateAction<T[]>> = useCallback((action) => {
    setState((current) => ({
      ...current,
      items:
        typeof action === "function"
          ? (action as (items: T[]) => T[])(current.items)
          : action,
    }));
  }, []);

  const loadMore = useCallback(async () => {
    const snapshot = stateRef.current;
    if (loadingSourceRef.current === snapshot.source || !snapshot.hasMore)
      return;

    const source = snapshot.source;
    loadingSourceRef.current = source;
    setState((current) =>
      current.source === source
        ? { ...current, loadingMore: true, loadMoreError: false }
        : current,
    );

    try {
      const nextPage = await loadPage(snapshot.currentPage + 1);
      setState((current) =>
        current.source === source
          ? {
              ...current,
              items: mergeItems(current.items, nextPage.items, getKey),
              currentPage: nextPage.currentPage,
              totalCount: nextPage.totalCount,
              hasMore: nextPage.hasMore,
            }
          : current,
      );
    } catch {
      setState((current) =>
        current.source === source
          ? { ...current, loadMoreError: true }
          : current,
      );
    } finally {
      if (loadingSourceRef.current === source) loadingSourceRef.current = null;
      setState((current) =>
        current.source === source
          ? { ...current, loadingMore: false }
          : current,
      );
    }
  }, [getKey, loadPage]);

  return {
    items: state.items,
    setItems,
    currentPage: state.currentPage,
    loadingMore: state.loadingMore,
    loadMoreError: state.loadMoreError,
    hasMore: state.hasMore,
    totalCount: state.totalCount,
    loadMore,
  };
}

interface InfinitePageState<T> {
  source: object;
  initialPage: InfinitePage<T>;
  identity: string;
  pageOneKeys: Set<string>;
  items: T[];
  currentPage: number;
  totalCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: boolean;
}

function createState<T>(
  initialPage: InfinitePage<T>,
  identity: string,
  getKey: (item: T) => string,
): InfinitePageState<T> {
  return {
    source: {},
    initialPage,
    identity,
    pageOneKeys: new Set(initialPage.items.map(getKey)),
    items: initialPage.items,
    currentPage: initialPage.currentPage,
    totalCount: initialPage.totalCount,
    hasMore: initialPage.hasMore,
    loadingMore: false,
    loadMoreError: false,
  };
}

function mergeRefreshedFirstPage<T>(
  current: InfinitePageState<T>,
  initialPage: InfinitePage<T>,
  getKey: (item: T) => string,
): InfinitePageState<T> {
  const nextPageOneKeys = new Set(initialPage.items.map(getKey));
  const preservedTail = current.items.filter((item) => {
    const key = getKey(item);
    return !current.pageOneKeys.has(key) && !nextPageOneKeys.has(key);
  });
  const items = [...initialPage.items, ...preservedTail];
  const hasMore =
    initialPage.hasMore &&
    (current.hasMore || items.length < initialPage.totalCount);
  return {
    ...current,
    initialPage,
    pageOneKeys: nextPageOneKeys,
    items,
    totalCount: initialPage.totalCount,
    hasMore,
  };
}

function mergeItems<T>(
  current: readonly T[],
  incoming: readonly T[],
  getKey: (item: T) => string,
): T[] {
  const merged = new Map(current.map((item) => [getKey(item), item]));
  for (const item of incoming) merged.set(getKey(item), item);
  return [...merged.values()];
}
