"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

const PROGRAMMATIC_SCROLL_LOCK_MS = 700;
const MIN_READING_ZONE_PX = 16;
const MAX_READING_ZONE_PX = 80;
const BOTTOM_THRESHOLD_PX = 8;

interface ScrollLock {
  timerId: number;
  cleanup: () => void;
}

export function useCategoryScrollSpy({
  anchorCategoryKey,
  sectionKeys,
  enabled,
  hasMore,
  getStickyOffset,
}: {
  anchorCategoryKey: string;
  sectionKeys: readonly string[];
  enabled: boolean;
  hasMore: boolean;
  getStickyOffset: () => number;
}): {
  activeCategoryKey: string;
  listContainerRef: RefObject<HTMLDivElement | null>;
  registerSection: (
    categoryKey: string,
  ) => (element: HTMLElement | null) => void;
  scrollToLoadedSection: (categoryKey: string) => boolean;
  scrollToListTop: () => void;
} {
  const [scrolledCategoryKey, setScrolledCategoryKey] = useState<string | null>(
    null,
  );
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const sectionElementsRef = useRef(new Map<string, HTMLElement>());
  const sectionCallbacksRef = useRef(
    new Map<string, (element: HTMLElement | null) => void>(),
  );
  const scrollLockRef = useRef<ScrollLock | null>(null);
  const getStickyOffsetRef = useRef(getStickyOffset);

  useEffect(() => {
    getStickyOffsetRef.current = getStickyOffset;
  }, [getStickyOffset]);

  const releaseScrollLock = useCallback(() => {
    const activeLock = scrollLockRef.current;
    if (!activeLock) return;
    scrollLockRef.current = null;
    window.clearTimeout(activeLock.timerId);
    activeLock.cleanup();
  }, []);

  useEffect(() => () => releaseScrollLock(), [releaseScrollLock]);

  const registerSection = useCallback((categoryKey: string) => {
    let callback = sectionCallbacksRef.current.get(categoryKey);
    if (!callback) {
      callback = (element: HTMLElement | null) => {
        if (element) {
          sectionElementsRef.current.set(categoryKey, element);
        } else {
          sectionElementsRef.current.delete(categoryKey);
        }
      };
      sectionCallbacksRef.current.set(categoryKey, callback);
    }
    return callback;
  }, []);

  const activeCategoryKey =
    enabled &&
    scrolledCategoryKey !== null &&
    sectionKeys.includes(scrolledCategoryKey)
      ? scrolledCategoryKey
      : anchorCategoryKey;

  const sectionKeysSignature = sectionKeys.join("\0");

  useEffect(() => {
    const anchorElement = listContainerRef.current;
    if (!anchorElement) return;
    const scrollParent = getScrollParent(anchorElement);
    const target = scrollParent ?? document.documentElement;
    const previousScrollPaddingTop = target.style.scrollPaddingTop;

    const applyScrollPadding = () => {
      const offset = Math.ceil(getStickyOffsetRef.current());
      if (offset > 0) {
        target.style.scrollPaddingTop = `${offset + 12}px`;
      }
    };

    applyScrollPadding();
    window.addEventListener("resize", applyScrollPadding);
    return () => {
      window.removeEventListener("resize", applyScrollPadding);
      target.style.scrollPaddingTop = previousScrollPaddingTop;
    };
  }, [enabled, sectionKeysSignature]);

  useEffect(() => {
    if (!enabled || sectionKeys.length <= 1) return;

    const anchorElement =
      listContainerRef.current ??
      sectionElementsRef.current.get(sectionKeys[0] ?? "") ??
      null;
    if (!anchorElement) return;

    const scrollParent = getScrollParent(anchorElement);
    const scrollTarget: EventTarget = scrollParent ?? window;
    let rafId: number | null = null;

    const syncActiveSection = () => {
      rafId = null;
      if (scrollLockRef.current) return;

      const rootRect = scrollParent?.getBoundingClientRect();
      const rootTop = rootRect ? rootRect.top : 0;
      const rootBottom = rootRect ? rootRect.bottom : window.innerHeight;
      const scrollTop = scrollParent ? scrollParent.scrollTop : window.scrollY;
      const clientHeight = scrollParent
        ? scrollParent.clientHeight
        : window.innerHeight;
      const scrollHeight = scrollParent
        ? scrollParent.scrollHeight
        : document.documentElement.scrollHeight;
      const stickyOffset = getStickyOffsetRef.current();
      const visibleContentHeight = Math.max(0, clientHeight - stickyOffset);
      const readingZoneOffset = Math.min(
        MAX_READING_ZONE_PX,
        Math.max(MIN_READING_ZONE_PX, Math.round(visibleContentHeight * 0.2)),
      );
      const readingLine = rootTop + stickyOffset + readingZoneOffset;

      if (
        !hasMore &&
        scrollTop > 0 &&
        scrollHeight > clientHeight &&
        scrollTop + clientHeight >= scrollHeight - BOTTOM_THRESHOLD_PX
      ) {
        const lastKey = sectionKeys[sectionKeys.length - 1];
        const lastElement = lastKey
          ? sectionElementsRef.current.get(lastKey)
          : undefined;
        if (lastKey && lastElement) {
          const lastRect = lastElement.getBoundingClientRect();
          if (lastRect.top < rootBottom) {
            setScrolledCategoryKey((current) =>
              current === lastKey ? current : lastKey,
            );
            return;
          }
        }
      }

      let candidate = sectionKeys[0] ?? anchorCategoryKey;
      for (const key of sectionKeys) {
        const element = sectionElementsRef.current.get(key);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= readingLine) {
          candidate = key;
        } else {
          break;
        }
      }

      setScrolledCategoryKey((current) =>
        current === candidate ? current : candidate,
      );
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncActiveSection);
    };

    syncActiveSection();
    scrollTarget.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scrollTarget.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
    };
  }, [anchorCategoryKey, enabled, hasMore, sectionKeys, sectionKeysSignature]);

  const scrollToLoadedSection = useCallback(
    (categoryKey: string) => {
      if (!enabled || !sectionKeys.includes(categoryKey)) return false;
      const element = sectionElementsRef.current.get(categoryKey);
      if (!element) return false;

      releaseScrollLock();
      setScrolledCategoryKey(categoryKey);

      const scrollParent = getScrollParent(element);
      const scrollTarget: EventTarget = scrollParent ?? window;
      const rootTop = scrollParent
        ? scrollParent.getBoundingClientRect().top
        : 0;
      const currentScrollTop = scrollParent
        ? scrollParent.scrollTop
        : window.scrollY;
      const targetTop = Math.max(
        0,
        currentScrollTop +
          (element.getBoundingClientRect().top - rootTop) -
          getStickyOffsetRef.current(),
      );

      const unlock = () => releaseScrollLock();
      scrollTarget.addEventListener("scrollend", unlock, { once: true });
      scrollTarget.addEventListener("wheel", unlock, {
        once: true,
        passive: true,
      });
      scrollTarget.addEventListener("touchstart", unlock, {
        once: true,
        passive: true,
      });
      scrollTarget.addEventListener("pointerdown", unlock, {
        once: true,
        passive: true,
      });
      const timerId = window.setTimeout(unlock, PROGRAMMATIC_SCROLL_LOCK_MS);
      scrollLockRef.current = {
        timerId,
        cleanup: () => {
          scrollTarget.removeEventListener("scrollend", unlock);
          scrollTarget.removeEventListener("wheel", unlock);
          scrollTarget.removeEventListener("touchstart", unlock);
          scrollTarget.removeEventListener("pointerdown", unlock);
        },
      };

      scrollContainerToTop(scrollParent, targetTop, getScrollBehavior());
      return true;
    },
    [enabled, releaseScrollLock, sectionKeys],
  );

  const scrollToListTop = useCallback(() => {
    releaseScrollLock();
    setScrolledCategoryKey(null);
    const listElement = listContainerRef.current;
    if (!listElement) return;
    const scrollParent = getScrollParent(listElement);
    const rootTop = scrollParent ? scrollParent.getBoundingClientRect().top : 0;
    const currentScrollTop = scrollParent
      ? scrollParent.scrollTop
      : window.scrollY;
    const listTop = Math.max(
      0,
      currentScrollTop +
        (listElement.getBoundingClientRect().top - rootTop) -
        getStickyOffsetRef.current(),
    );
    if (currentScrollTop > listTop + 4) {
      scrollContainerToTop(scrollParent, listTop, "auto");
    }
  }, [releaseScrollLock]);

  return {
    activeCategoryKey,
    listContainerRef,
    registerSection,
    scrollToLoadedSection,
    scrollToListTop,
  };
}

export function scrollTabIntoHorizontalView(
  container: HTMLElement | null,
  tab: HTMLElement | null,
): void {
  if (!container || !tab) return;
  const maxScrollLeft = container.scrollWidth - container.clientWidth;
  if (maxScrollLeft <= 0) return;

  const containerRect = container.getBoundingClientRect();
  const tabRect = tab.getBoundingClientRect();
  const padding = 12;
  const isComfortablyVisible =
    tabRect.left >= containerRect.left + padding &&
    tabRect.right <= containerRect.right - padding;
  if (isComfortablyVisible) return;

  const tabCenterInScroll =
    container.scrollLeft +
    (tabRect.left - containerRect.left) +
    tabRect.width / 2;
  const targetLeft = Math.min(
    Math.max(0, tabCenterInScroll - container.clientWidth / 2),
    maxScrollLeft,
  );

  if (typeof container.scrollTo === "function") {
    container.scrollTo({ left: targetLeft, behavior: getScrollBehavior() });
  } else {
    container.scrollLeft = targetLeft;
  }
}

export function scrollItemIntoVerticalRail(
  container: HTMLElement | null,
  item: HTMLElement | null,
): void {
  if (!container || !item) return;
  const maxScrollTop = container.scrollHeight - container.clientHeight;
  if (maxScrollTop <= 0) return;

  const containerRect = container.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  const padding = 8;
  const isVisible =
    itemRect.top >= containerRect.top + padding &&
    itemRect.bottom <= containerRect.bottom - padding;
  if (isVisible) return;

  const itemCenterInScroll =
    container.scrollTop +
    (itemRect.top - containerRect.top) +
    itemRect.height / 2;
  const targetTop = Math.min(
    Math.max(0, itemCenterInScroll - container.clientHeight / 2),
    maxScrollTop,
  );

  if (typeof container.scrollTo === "function") {
    container.scrollTo({ top: targetTop, behavior: getScrollBehavior() });
  } else {
    container.scrollTop = targetTop;
  }
}

function getScrollParent(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement;
  while (parent) {
    const overflowY = window.getComputedStyle(parent).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return parent;
    parent = parent.parentElement;
  }
  return null;
}

function scrollContainerToTop(
  scrollParent: HTMLElement | null,
  top: number,
  behavior: ScrollBehavior,
): void {
  if (scrollParent) {
    if (typeof scrollParent.scrollTo === "function") {
      scrollParent.scrollTo({ top, behavior });
    } else {
      scrollParent.scrollTop = top;
    }
    return;
  }
  if (typeof window.scrollTo === "function") {
    window.scrollTo({ top, behavior });
  }
}

function getScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}
