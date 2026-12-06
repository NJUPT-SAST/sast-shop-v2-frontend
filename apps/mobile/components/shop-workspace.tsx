"use client";

import { useRef, useState, type TouchEvent } from "react";
import { isLarkClientEnvironment, type DataSource } from "@sast-shop/api";
import { isFeishuAppLinkUrl } from "@sast-shop/domain";
import { ExpandableSearch } from "@workspace/ui/components/expandable-search";
import { useSearchHistory } from "@workspace/ui/hooks/use-search-history";
import { cn } from "@workspace/ui/lib/utils";
import {
  SHOP_CHANNELS,
  ShopChannelBar,
  ShopChannelComingSoon,
  ShopChannelPanel,
  type ShopChannelId,
} from "@workspace/ui/components/shop-channels";
import { BrandIllustration } from "@/components/brand-illustration";
import { CachedSpotMarketplace } from "@/components/cached-spot-marketplace";
import { useMobileScrollAtTop } from "@/components/mobile-scroll-context";
import { resolveTabSwipe } from "@/lib/tab-swipe";

const SWIPE_IGNORED_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [data-no-tab-swipe="true"]';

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
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const { history, addHistory, removeHistory, clearHistory } = useSearchHistory(
    "sast-shop:search-history:shop",
  );
  const isAtTop = useMobileScrollAtTop();
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const searchExpanded =
    activeChannel === "market" && (searchOpen || query.length > 0);
  const searchOverlayActive = searchExpanded && query.trim().length === 0;

  function selectChannel(nextChannel: ShopChannelId) {
    if (nextChannel !== "market") {
      setSearchOpen(false);
    }
    setActiveChannel(nextChannel);
  }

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
      selectChannel(nextChannel.id);
    }
  }

  function handleTouchCancel() {
    touchStartRef.current = null;
  }

  return (
    <div
      className="flex flex-1 flex-col gap-3 pt-1 pb-6"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      <h1 className="sr-only">商城</h1>

      <header
        data-translucent={searchOverlayActive ? undefined : "background"}
        data-scrolled={isAtTop ? "false" : "true"}
        className={cn(
          "sticky top-0 -mx-4 px-4 pt-3 pb-2 transition-[border-color,box-shadow] md:-mx-6 md:px-6",
          searchExpanded ? "z-40" : "z-20",
          searchOverlayActive
            ? "pointer-events-none border-transparent bg-transparent shadow-none"
            : cn(
                "bg-background/92 backdrop-blur-md",
                !isAtTop &&
                  "border-b border-border/60 shadow-[0_2px_8px_rgba(0,0,0,0.04)]",
              ),
        )}
      >
        <div className="relative flex h-11 w-full items-center justify-between gap-2">
          <div
            aria-hidden={searchExpanded || undefined}
            className={cn(
              "min-w-0 flex-1 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              activeChannel === "market" && "pr-13",
              searchExpanded &&
                "pointer-events-none -translate-x-2 scale-[0.96] opacity-0",
            )}
          >
            <ShopChannelBar
              value={activeChannel}
              onValueChange={selectChannel}
              variant="mobile"
            />
          </div>
          {activeChannel === "market" ? (
            <ExpandableSearch
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery("")}
              open={searchOpen}
              onOpenChange={setSearchOpen}
              history={history}
              onSelectHistory={(term) => setQuery(term)}
              onRemoveHistory={removeHistory}
              onClearHistory={clearHistory}
              onCommitSearch={addHistory}
              triggerLabel="搜索现货商品"
              aria-label="搜索现货商品"
              placeholder="搜索商品、规格、店铺或条码"
              maxLength={200}
            />
          ) : null}
        </div>
      </header>

      <ShopChannelPanel channel={activeChannel}>
        {activeChannel === "market" ? (
          <CachedSpotMarketplace
            dataSource={dataSource}
            connectBaseUrl={connectBaseUrl}
            authRequired={authRequired}
            refreshKey={refreshKey}
            query={query}
            onQueryChange={setQuery}
            onCommitSearch={addHistory}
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
