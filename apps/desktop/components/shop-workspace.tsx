"use client";

import { useState } from "react";
import { isLarkClientEnvironment, type DataSource } from "@sast-shop/api";
import { isFeishuAppLinkUrl } from "@sast-shop/domain";
import { SearchInput } from "@workspace/ui/components/search-input";
import {
  ShopChannelBar,
  ShopChannelComingSoon,
  ShopChannelPanel,
  type ShopChannelId,
} from "@workspace/ui/components/shop-channels";
import { CachedSpotMarketplace } from "@/components/cached-spot-marketplace";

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

  return (
    <div className="space-y-6">
      <h1 className="sr-only">商城</h1>

      <section className="flex flex-wrap items-center justify-between gap-4">
        <ShopChannelBar
          value={activeChannel}
          onValueChange={setActiveChannel}
          variant="desktop"
        />
        {activeChannel === "market" ? (
          <search className="w-full max-w-sm">
            <SearchInput
              aria-label="搜索现货商品"
              value={query}
              maxLength={200}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery("")}
              placeholder="搜索商品、店铺或条码"
            />
          </search>
        ) : null}
      </section>

      <ShopChannelPanel channel={activeChannel}>
        {activeChannel === "market" ? (
          <CachedSpotMarketplace
            dataSource={dataSource}
            connectBaseUrl={connectBaseUrl}
            authRequired={authRequired}
            refreshKey={refreshKey}
            query={query}
            onQueryChange={setQuery}
          />
        ) : (
          <ShopChannelComingSoon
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
