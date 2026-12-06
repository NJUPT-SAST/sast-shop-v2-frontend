"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "#lib/utils";

export type DisplayTabOption<T extends string = string> = {
  readonly value: T;
  readonly label: string;
};

export function DisplayTabBar<T extends string>({
  items,
  value,
  onValueChange,
  ariaLabel,
  variant = "mobile",
  className,
}: {
  items: readonly DisplayTabOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  ariaLabel: string;
  variant?: "mobile" | "desktop";
  className?: string;
}) {
  const isDesktop = variant === "desktop";
  const barWidth = isDesktop ? 24 : 20;
  const tablistRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const hasMeasuredRef = useRef(false);
  const [indicator, setIndicator] = useState<{
    left: number;
    ready: boolean;
    animated: boolean;
  }>({ left: 0, ready: false, animated: false });

  useLayoutEffect(() => {
    const syncIndicator = (allowAnimation: boolean) => {
      const tab = tabRefs.current[value];
      if (!tab) return;
      const center = tab.offsetLeft + tab.offsetWidth / 2;
      const nextLeft = center - barWidth / 2;
      const shouldAnimate = allowAnimation && hasMeasuredRef.current;
      hasMeasuredRef.current = true;
      setIndicator((current) =>
        current.ready &&
        Math.abs(current.left - nextLeft) < 0.5 &&
        current.animated === shouldAnimate
          ? current
          : { left: nextLeft, ready: true, animated: shouldAnimate },
      );
    };

    syncIndicator(true);

    const tablist = tablistRef.current;
    if (!tablist || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncIndicator(false));
    observer.observe(tablist);
    return () => observer.disconnect();
  }, [barWidth, value, items]);

  function selectTab(nextValue: T, moveFocus: boolean) {
    if (nextValue !== value) {
      onValueChange(nextValue);
    }
    const tab = tabRefs.current[nextValue];
    if (moveFocus) {
      tab?.focus();
    }
    tab?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (items.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + items.length) % items.length;
    } else if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % items.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = items.length - 1;
    }

    if (nextIndex === null) return;
    const nextItem = items[nextIndex];
    if (!nextItem) return;
    event.preventDefault();
    selectTab(nextItem.value, true);
  }

  return (
    <div
      ref={tablistRef}
      role="tablist"
      aria-label={ariaLabel}
      data-slot="display-tab-bar"
      className={cn(
        "app-scrollbar relative flex min-w-0 items-end overflow-x-auto pb-1.5",
        isDesktop ? "gap-4" : "gap-3",
        className,
      )}
    >
      {items.map((item, index) => {
        const active = value === item.value;
        return (
          <button
            key={item.value}
            ref={(node) => {
              tabRefs.current[item.value] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            data-state={active ? "active" : "inactive"}
            tabIndex={active ? 0 : -1}
            onClick={() => selectTab(item.value, false)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "relative inline-flex shrink-0 cursor-pointer flex-col items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              !isDesktop &&
                "after:absolute after:-inset-x-1.5 after:-inset-y-1.5 after:content-['']",
            )}
          >
            <span
              className={cn(
                "inline-block origin-bottom transition-[transform,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                isDesktop
                  ? "text-3xl leading-9 tracking-tight"
                  : "text-xl leading-7 tracking-tight",
                active
                  ? isDesktop
                    ? "scale-100 font-semibold text-foreground"
                    : "scale-100 font-bold text-foreground"
                  : isDesktop
                    ? "scale-[0.64] font-medium text-muted-foreground hover:text-foreground"
                    : "scale-[0.76] font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </span>
            {!indicator.ready && active ? (
              <span
                aria-hidden="true"
                data-slot="display-tab-indicator"
                className={cn(
                  "pointer-events-none absolute -bottom-1.5 left-1/2 h-[3px] -translate-x-1/2 rounded-full bg-primary",
                  isDesktop ? "w-6" : "w-5",
                )}
              />
            ) : null}
          </button>
        );
      })}
      {indicator.ready ? (
        <span
          aria-hidden="true"
          data-slot="display-tab-indicator"
          className={cn(
            "pointer-events-none absolute bottom-0 left-0 h-[3px] rounded-full bg-primary",
            isDesktop ? "w-6" : "w-5",
            indicator.animated &&
              "transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          )}
          style={{ transform: `translateX(${indicator.left}px)` }}
        />
      ) : null}
    </div>
  );
}

export function DisplayTabPanel<T extends string>({
  value,
  items,
  children,
  className,
}: {
  value: T;
  items: readonly DisplayTabOption<T>[];
  children: ReactNode;
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousValueRef = useRef<T>(value);

  useLayoutEffect(() => {
    const previous = previousValueRef.current;
    previousValueRef.current = value;
    if (previous === value) return;

    const panel = panelRef.current;
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!panel?.animate || reducedMotion) return;

    const nextIndex = items.findIndex((item) => item.value === value);
    const previousIndex = items.findIndex((item) => item.value === previous);
    const direction = nextIndex >= previousIndex ? 1 : -1;
    const animation = panel.animate(
      [
        { transform: `translateX(${direction * 28}px)`, opacity: 0.45 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );

    return () => {
      animation.cancel();
    };
  }, [items, value]);

  return (
    <div
      ref={panelRef}
      data-slot="display-tab-panel"
      className={cn("flex min-w-0 flex-1 flex-col", className)}
    >
      {children}
    </div>
  );
}
