"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { InfinitePage } from "#hooks/use-infinite-page";

export interface CategoryFeedSection<T> {
  categoryKey: string;
  items: T[];
  currentPage: number;
  totalCount: number;
  hasMore: boolean;
}

interface CategoryFeedState<T> {
  source: object;
  identity: string;
  initialPage: InfinitePage<T>;
  pageOneKeys: Set<string>;
  sections: CategoryFeedSection<T>[];
  loadingMore: boolean;
  loadMoreError: boolean;
}

export function useCategoryProductFeed<T>({
  anchorCategoryKey,
  orderedCategoryKeys,
  initialPage,
  loadCategoryPage,
  getKey,
  identity,
  enableAutoAdvance,
}: {
  anchorCategoryKey: string;
  orderedCategoryKeys: readonly string[];
  initialPage: InfinitePage<T>;
  loadCategoryPage: (
    categoryKey: string,
    page: number,
  ) => Promise<InfinitePage<T>>;
  getKey: (item: T) => string;
  identity: string;
  enableAutoAdvance: boolean;
}): {
  sections: CategoryFeedSection<T>[];
  loadedPages: number;
  loadingMore: boolean;
  loadMoreError: boolean;
  hasMore: boolean;
  totalLoadedCount: number;
  nextCategoryKey: string | null;
  loadMore: () => Promise<void>;
} {
  const [state, setState] = useState(() =>
    createState(anchorCategoryKey, initialPage, identity, getKey),
  );
  const stateRef = useRef(state);
  const loadingSourceRef = useRef<object | null>(null);
  const orderedKeysRef = useRef(orderedCategoryKeys);
  const enableAutoAdvanceRef = useRef(enableAutoAdvance);

  if (state.identity !== identity) {
    setState(createState(anchorCategoryKey, initialPage, identity, getKey));
  } else if (state.initialPage !== initialPage) {
    setState((current) =>
      mergeRefreshedAnchorPage(
        current,
        anchorCategoryKey,
        initialPage,
        identity,
        getKey,
      ),
    );
  }

  useEffect(() => {
    stateRef.current = state;
    orderedKeysRef.current = orderedCategoryKeys;
    enableAutoAdvanceRef.current = enableAutoAdvance;
  }, [enableAutoAdvance, orderedCategoryKeys, state]);

  const tail = state.sections[state.sections.length - 1];
  const nextCategoryKey =
    tail && !tail.hasMore && enableAutoAdvance
      ? findNextCategoryKey(orderedCategoryKeys, state.sections)
      : null;
  const hasMore = Boolean(tail?.hasMore || nextCategoryKey !== null);
  const totalLoadedCount = state.sections.reduce(
    (sum, section) => sum + section.items.length,
    0,
  );
  const loadedPages = state.sections.reduce(
    (sum, section) => sum + Math.max(section.currentPage, 1),
    0,
  );

  const loadMore = useCallback(async () => {
    const snapshot = stateRef.current;
    if (loadingSourceRef.current === snapshot.source) return;

    const currentTail = snapshot.sections[snapshot.sections.length - 1];
    if (!currentTail) return;

    let targetCategoryKey: string;
    let targetPage: number;
    let appendNewSection: boolean;

    if (currentTail.hasMore) {
      targetCategoryKey = currentTail.categoryKey;
      targetPage = currentTail.currentPage + 1;
      appendNewSection = false;
    } else if (enableAutoAdvanceRef.current) {
      const nextKey = findNextCategoryKey(
        orderedKeysRef.current,
        snapshot.sections,
      );
      if (!nextKey) return;
      targetCategoryKey = nextKey;
      targetPage = 1;
      appendNewSection = true;
    } else {
      return;
    }

    const source = snapshot.source;
    loadingSourceRef.current = source;
    setState((current) =>
      current.source === source
        ? { ...current, loadingMore: true, loadMoreError: false }
        : current,
    );

    try {
      const nextPage = await loadCategoryPage(targetCategoryKey, targetPage);
      setState((current) => {
        if (current.source !== source) return current;
        if (appendNewSection) {
          if (
            current.sections.some(
              (section) => section.categoryKey === targetCategoryKey,
            )
          ) {
            return current;
          }
          return {
            ...current,
            sections: [
              ...current.sections,
              {
                categoryKey: targetCategoryKey,
                items: nextPage.items,
                currentPage: nextPage.currentPage,
                totalCount: nextPage.totalCount,
                hasMore: nextPage.hasMore,
              },
            ],
          };
        }

        const lastIndex = current.sections.length - 1;
        const lastSection = current.sections[lastIndex];
        if (!lastSection || lastSection.categoryKey !== targetCategoryKey) {
          return current;
        }
        const updatedSections = [...current.sections];
        updatedSections[lastIndex] = {
          ...lastSection,
          items: mergeItems(lastSection.items, nextPage.items, getKey),
          currentPage: nextPage.currentPage,
          totalCount: nextPage.totalCount,
          hasMore: nextPage.hasMore,
        };
        return {
          ...current,
          sections: updatedSections,
        };
      });
    } catch {
      setState((current) =>
        current.source === source
          ? { ...current, loadMoreError: true }
          : current,
      );
    } finally {
      if (loadingSourceRef.current === source) {
        loadingSourceRef.current = null;
      }
      setState((current) =>
        current.source === source
          ? { ...current, loadingMore: false }
          : current,
      );
    }
  }, [getKey, loadCategoryPage]);

  return {
    sections: state.sections,
    loadedPages,
    loadingMore: state.loadingMore,
    loadMoreError: state.loadMoreError,
    hasMore,
    totalLoadedCount,
    nextCategoryKey,
    loadMore,
  };
}

function createState<T>(
  anchorCategoryKey: string,
  initialPage: InfinitePage<T>,
  identity: string,
  getKey: (item: T) => string,
): CategoryFeedState<T> {
  return {
    source: {},
    identity,
    initialPage,
    pageOneKeys: new Set(initialPage.items.map(getKey)),
    sections: [
      {
        categoryKey: anchorCategoryKey,
        items: initialPage.items,
        currentPage: initialPage.currentPage,
        totalCount: initialPage.totalCount,
        hasMore: initialPage.hasMore,
      },
    ],
    loadingMore: false,
    loadMoreError: false,
  };
}

function mergeRefreshedAnchorPage<T>(
  current: CategoryFeedState<T>,
  anchorCategoryKey: string,
  initialPage: InfinitePage<T>,
  identity: string,
  getKey: (item: T) => string,
): CategoryFeedState<T> {
  const firstSection = current.sections[0];
  if (!firstSection || firstSection.categoryKey !== anchorCategoryKey) {
    return createState(anchorCategoryKey, initialPage, identity, getKey);
  }

  if (current.sections.length === 1 && firstSection.currentPage === 1) {
    return createState(anchorCategoryKey, initialPage, identity, getKey);
  }

  const nextPageOneKeys = new Set(initialPage.items.map(getKey));
  const preservedTail =
    firstSection.currentPage > 1 && initialPage.hasMore
      ? firstSection.items.filter((item) => {
          const key = getKey(item);
          return !current.pageOneKeys.has(key) && !nextPageOneKeys.has(key);
        })
      : [];
  const items = [...initialPage.items, ...preservedTail];
  const hasMore =
    initialPage.hasMore &&
    (firstSection.hasMore || items.length < initialPage.totalCount);

  const updatedFirst: CategoryFeedSection<T> = {
    ...firstSection,
    items,
    currentPage:
      firstSection.currentPage > 1 && initialPage.hasMore
        ? firstSection.currentPage
        : initialPage.currentPage,
    totalCount: initialPage.totalCount,
    hasMore,
  };

  return {
    ...current,
    initialPage,
    pageOneKeys: nextPageOneKeys,
    sections: [updatedFirst, ...current.sections.slice(1)],
  };
}

function findNextCategoryKey<T>(
  orderedCategoryKeys: readonly string[],
  sections: readonly CategoryFeedSection<T>[],
): string | null {
  const tail = sections[sections.length - 1];
  if (!tail) return null;
  const tailIndex = orderedCategoryKeys.indexOf(tail.categoryKey);
  if (tailIndex < 0) return null;
  const loadedKeys = new Set(sections.map((section) => section.categoryKey));
  for (let index = tailIndex + 1; index < orderedCategoryKeys.length; index++) {
    const candidate = orderedCategoryKeys[index];
    if (candidate && !loadedKeys.has(candidate)) {
      return candidate;
    }
  }
  return null;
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
