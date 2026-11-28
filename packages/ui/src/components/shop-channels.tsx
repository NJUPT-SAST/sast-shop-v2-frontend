"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { RiTeamLine } from "@remixicon/react";
import { Button } from "#components/button";
import { Empty } from "#components/empty";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "#components/responsive-dialog";
import { cn } from "#lib/utils";

export const SHOP_CHANNELS = [
  { id: "market", label: "集市" },
  { id: "official", label: "官方" },
  { id: "secondhand", label: "闲置" },
  { id: "token", label: "Token" },
] as const;

export type ShopChannelId = (typeof SHOP_CHANNELS)[number]["id"];

function getChannelIndex(channel: ShopChannelId) {
  return SHOP_CHANNELS.findIndex((item) => item.id === channel);
}

export function ShopChannelBar({
  value,
  onValueChange,
  variant = "mobile",
  className,
}: {
  value: ShopChannelId;
  onValueChange: (channel: ShopChannelId) => void;
  variant?: "mobile" | "desktop";
  className?: string;
}) {
  const isDesktop = variant === "desktop";
  const barWidth = isDesktop ? 24 : 20;
  const tablistRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<ShopChannelId, HTMLButtonElement | null>>>(
    {},
  );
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
  }, [barWidth, value]);

  return (
    <div
      ref={tablistRef}
      role="tablist"
      aria-label="商城频道"
      className={cn(
        "app-scrollbar relative flex min-w-0 items-end overflow-x-auto pb-1.5",
        isDesktop ? "gap-4" : "gap-3",
        className,
      )}
    >
      {SHOP_CHANNELS.map((channel) => {
        const active = value === channel.id;
        return (
          <button
            key={channel.id}
            ref={(node) => {
              tabRefs.current[channel.id] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onValueChange(channel.id)}
            className="relative inline-flex shrink-0 cursor-pointer flex-col items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
              {channel.label}
            </span>
            {!indicator.ready && active ? (
              <span
                aria-hidden="true"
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

export function ShopChannelPanel({
  channel,
  children,
  className,
}: {
  channel: ShopChannelId;
  children: ReactNode;
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousChannelRef = useRef<ShopChannelId>(channel);

  useLayoutEffect(() => {
    const previous = previousChannelRef.current;
    previousChannelRef.current = channel;
    if (previous === channel) return;

    const panel = panelRef.current;
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!panel?.animate || reducedMotion) return;

    const direction =
      getChannelIndex(channel) >= getChannelIndex(previous) ? 1 : -1;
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
  }, [channel]);

  return (
    <div ref={panelRef} className={cn("flex min-w-0 flex-1 flex-col", className)}>
      {children}
    </div>
  );
}

export function ShopChannelComingSoon({
  illustration,
  icon,
  discussionGroupUrl,
  onConfirmJoin,
  className,
}: {
  illustration?: ReactNode;
  icon?: ReactNode;
  discussionGroupUrl?: string | null;
  onConfirmJoin?: (url: string) => void;
  className?: string;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  function handleConfirmJoin() {
    if (!discussionGroupUrl) return;
    setConfirmOpen(false);
    if (onConfirmJoin) {
      onConfirmJoin(discussionGroupUrl);
    } else {
      window.open(discussionGroupUrl, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <>
      <Empty
        className={cn("flex-1 py-16", className)}
        illustration={illustration}
        icon={
          illustration
            ? undefined
            : (icon ?? <RiTeamLine className="size-5" aria-hidden="true" />)
        }
        title="功能开发中，敬请期待"
        action={
          discussionGroupUrl ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(true)}
            >
              加入我们
            </Button>
          ) : undefined
        }
      />

      {discussionGroupUrl ? (
        <ResponsiveDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <ResponsiveDialogContent className="px-4 pb-6 sm:max-w-sm sm:px-6">
            <ResponsiveDialogHeader className="px-0 text-left">
              <ResponsiveDialogTitle>加入 Shop 需求讨论群</ResponsiveDialogTitle>
              <ResponsiveDialogDescription>
                确认打开飞书加入 Shop 需求讨论群吗
              </ResponsiveDialogDescription>
            </ResponsiveDialogHeader>
            <ResponsiveDialogFooter className="flex-row items-center justify-end gap-2 px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmOpen(false)}
              >
                暂不加入
              </Button>
              <Button type="button" onClick={handleConfirmJoin}>
                确认加入
              </Button>
            </ResponsiveDialogFooter>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      ) : null}
    </>
  );
}
