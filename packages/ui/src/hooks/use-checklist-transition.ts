"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";

const MAX_ANIMATED_ITEMS = 200;
const CARD_TRANSITION_DURATION_MS = 260;
const CARD_TRANSITION_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";

interface ViewTransitionLike {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
}

type ScopedViewTransitionElement = HTMLElement & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

export interface ChecklistTransitionOptions {
  activeItemId?: string;
  announcement?: string;
  itemCount?: number;
}

let activeDocumentTransitions = 0;

function acquireDocumentTransition() {
  activeDocumentTransitions += 1;
  document.documentElement.dataset.checklistTransition = "active";
}

function releaseDocumentTransition() {
  activeDocumentTransitions = Math.max(0, activeDocumentTransitions - 1);
  if (activeDocumentTransitions === 0) {
    delete document.documentElement.dataset.checklistTransition;
  }
}

function sanitizeIdent(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-") || "item";
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function markActiveItem(container: HTMLElement, activeItemId?: string) {
  for (const el of container.querySelectorAll<HTMLElement>(
    "[data-checklist-item]",
  )) {
    if (activeItemId && el.dataset.checklistItem === activeItemId) {
      el.dataset.checklistActive = "true";
    } else {
      delete el.dataset.checklistActive;
    }
  }
}

function clearContainerTransitionState(container: HTMLElement) {
  delete container.dataset.checklistTransitioning;
  for (const el of container.querySelectorAll<HTMLElement>(
    "[data-checklist-active]",
  )) {
    delete el.dataset.checklistActive;
  }
}

function runFlipFallback(
  container: HTMLElement,
  update: () => void,
  activeItemId?: string,
) {
  const previousRects = new Map<string, DOMRect>();
  let hasMeasuredBox = false;

  for (const el of container.querySelectorAll<HTMLElement>(
    "[data-checklist-item]",
  )) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      hasMeasuredBox = true;
    }
    const key = el.dataset.checklistItem;
    if (key) {
      previousRects.set(key, rect);
    }
  }

  if (!hasMeasuredBox) {
    update();
    return;
  }

  flushSync(update);

  for (const el of container.querySelectorAll<HTMLElement>(
    "[data-checklist-item]",
  )) {
    if (typeof el.animate !== "function") continue;
    const key = el.dataset.checklistItem;
    if (!key) continue;
    const prevRect = previousRects.get(key);
    if (!prevRect) continue;

    const nextRect = el.getBoundingClientRect();
    const dx = prevRect.left - nextRect.left;
    const dy = prevRect.top - nextRect.top;
    if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) continue;

    const isActiveMovedItem = activeItemId != null && key === activeItemId;
    const prevPosition = el.style.position;
    const prevZIndex = el.style.zIndex;
    if (isActiveMovedItem) {
      el.style.position = "relative";
      el.style.zIndex = "2";
    }

    const animation = el.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: "translate3d(0, 0, 0)" },
      ],
      {
        duration: CARD_TRANSITION_DURATION_MS,
        easing: CARD_TRANSITION_EASING,
      },
    );

    if (isActiveMovedItem) {
      const restoreLayer = () => {
        el.style.position = prevPosition;
        el.style.zIndex = prevZIndex;
      };
      animation.addEventListener("finish", restoreLayer, { once: true });
      animation.addEventListener("cancel", restoreLayer, { once: true });
    }
  }
}

export function useChecklistTransition() {
  const rawScopeId = useId();
  const scopeId = rawScopeId.replace(/[^a-zA-Z0-9_-]/g, "") || "list";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const generationRef = useRef(0);
  const ownedDocumentTransitionsRef = useRef(0);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const container = containerRef.current;
    return () => {
      if (container) {
        clearContainerTransitionState(container);
      }
      while (ownedDocumentTransitionsRef.current > 0) {
        ownedDocumentTransitionsRef.current -= 1;
        releaseDocumentTransition();
      }
    };
  }, []);

  const getItemProps = useCallback(
    (itemId: string) => ({
      "data-checklist-item": itemId,
      style: {
        "--checklist-vt-name": `checklist-card-${scopeId}-${sanitizeIdent(itemId)}`,
      } as CSSProperties,
    }),
    [scopeId],
  );

  const runTransition = useCallback(
    (update: () => void, options?: ChecklistTransitionOptions) => {
      const applyUpdate = () => {
        update();
        if (options?.announcement) {
          setAnnouncement(options.announcement);
        }
      };

      const container = containerRef.current as ScopedViewTransitionElement | null;
      if (
        typeof window === "undefined" ||
        typeof document === "undefined" ||
        !container ||
        prefersReducedMotion() ||
        (options?.itemCount != null && options.itemCount > MAX_ANIMATED_ITEMS)
      ) {
        applyUpdate();
        return;
      }

      const supportsScoped =
        typeof Element !== "undefined" &&
        "startViewTransition" in Element.prototype &&
        typeof container.startViewTransition === "function";
      const doc = document as ViewTransitionDocument;
      const supportsDocument = typeof doc.startViewTransition === "function";

      if (!supportsScoped && !supportsDocument) {
        runFlipFallback(container, applyUpdate, options?.activeItemId);
        return;
      }

      generationRef.current += 1;
      const generation = generationRef.current;
      container.dataset.checklistTransitioning = "true";
      markActiveItem(container, options?.activeItemId);

      const useDocumentFallback = !supportsScoped;
      let documentAcquired = false;
      const releaseOwnedDocument = () => {
        if (!documentAcquired) return;
        documentAcquired = false;
        ownedDocumentTransitionsRef.current = Math.max(
          0,
          ownedDocumentTransitionsRef.current - 1,
        );
        releaseDocumentTransition();
      };

      try {
        if (useDocumentFallback) {
          acquireDocumentTransition();
          ownedDocumentTransitionsRef.current += 1;
          documentAcquired = true;
        }

        const commit = () => {
          flushSync(applyUpdate);
          markActiveItem(container, options?.activeItemId);
        };

        const transition = supportsScoped
          ? container.startViewTransition!(commit)
          : doc.startViewTransition!(commit);

        transition.ready.catch(() => {});
        transition.finished
          .catch(() => {})
          .finally(() => {
            releaseOwnedDocument();
            if (generationRef.current === generation) {
              clearContainerTransitionState(container);
            }
          });
      } catch {
        releaseOwnedDocument();
        if (generationRef.current === generation) {
          clearContainerTransitionState(container);
        }
        applyUpdate();
      }
    },
    [],
  );

  return {
    containerRef,
    announcement,
    getItemProps,
    runTransition,
  };
}
