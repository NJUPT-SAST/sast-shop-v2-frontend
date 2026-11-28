"use client";

import { useRef, useState, type TouchEvent } from "react";
import { isLarkClientEnvironment, type DataSource } from "@sast-shop/api";
import { isFeishuAppLinkUrl } from "@sast-shop/domain";
import {
  SHOP_CHANNELS,
  ShopChannelBar,
  ShopChannelComingSoon,
  ShopChannelPanel,
  type ShopChannelId,
} from "@workspace/ui/components/shop-channels";
import { BrandIllustration } from "@/components/brand-illustration";
import { CachedSpotMarketplace } from "@/components/cached-spot-marketplace";
import { resolveTabSwipe } from "@/lib/tab-swipe";

const SWIPE_IGNORED_SELECTOR =
  'input, textarea, select, [contenteditable="true"]';

function isHorizontallyScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement,
): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== boundary) {
    if (
      node instanceof HTMLElement &&
      node.scrollWidth > node.clientWidth + 1
    ) {
      const overflowX = window.getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function ShopWorkspace({
  dataSource,
  connectBaseUrl,
  discussionGroupUrl = null,
  authRequired = false,
  refreshKey,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  discussionGroupUrl?: string | null;
  authRequired?: boolean;
  refreshKey?: string;
}) {
  const [activeChannel, setActiveChannel] = useState<ShopChannelId>("market");
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = event.target;
    if (
      !(target instanceof Node) ||
      !event.currentTarget.contains(target) ||
      (target instanceof Element && target.closest(SWIPE_IGNORED_SELECTOR)) ||
      isHorizontallyScrollableAncestor(target, event.currentTarget)
    ) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0]!;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0]!;
    const direction = resolveTabSwipe(start, {
      x: touch.clientX,
      y: touch.clientY,
    });
    if (!direction) return;

    const currentIndex = SHOP_CHANNELS.findIndex(
      (item) => item.id === activeChannel,
    );
    const nextIndex =
      direction === "next" ? currentIndex + 1 : currentIndex - 1;
    const nextChannel = SHOP_CHANNELS[nextIndex];
    if (nextChannel) {
      setActiveChannel(nextChannel.id);
    }
  }

  function handleTouchCancel() {
    touchStartRef.current = null;
  }

  return (
    <div
      className="flex flex-1 flex-col gap-3 pt-4 pb-6"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      <h1 className="sr-only">商城</h1>

      <ShopChannelBar
        value={activeChannel}
        onValueChange={setActiveChannel}
        variant="mobile"
      />

      <ShopChannelPanel channel={activeChannel}>
        {activeChannel === "market" ? (
          <CachedSpotMarketplace
            dataSource={dataSource}
            connectBaseUrl={connectBaseUrl}
            authRequired={authRequired}
            refreshKey={refreshKey}
          />
        ) : (
          <ShopChannelComingSoon
            illustration={<BrandIllustration name="spot-empty" size={96} />}
            discussionGroupUrl={discussionGroupUrl}
            onConfirmJoin={openShopDiscussionGroup}
          />
        )}
      </ShopChannelPanel>
    </div>
  );
}

function openShopDiscussionGroup(url: string) {
  if (isLarkClientEnvironment(window.h5sdk)) {
    window.location.assign(
      isFeishuAppLinkUrl(url)
        ? url
        : `https://applink.feishu.cn/client/web_url/open?mode=window&url=${encodeURIComponent(url)}`,
    );
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
