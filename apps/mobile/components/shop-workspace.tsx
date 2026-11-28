"use client";

import { useState } from "react";
import { isLarkClientEnvironment, type DataSource } from "@sast-shop/api";
import { isFeishuAppLinkUrl } from "@sast-shop/domain";
import {
  ShopChannelBar,
  ShopChannelComingSoon,
  ShopChannelPanel,
  type ShopChannelId,
} from "@workspace/ui/components/shop-channels";
import { BrandIllustration } from "@/components/brand-illustration";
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

  return (
    <div className="flex flex-1 flex-col gap-3 pt-4 pb-6">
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
