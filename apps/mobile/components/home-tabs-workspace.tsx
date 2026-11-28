"use client";

import { Suspense, useEffect } from "react";
import type { DataSource } from "@sast-shop/api";
import { useMobileRouter as useRouter } from "@/components/mobile-navigation-feedback";
import { getFeishuLoginReturnTo } from "../../../config/feishu-redirect-uri";
import { GroupOverviewClient } from "./group-overview-client";
import { routeToMainTab, useMainTab } from "./main-tab-context";
import { OrdersPageClient } from "./orders-page-client";
import { ProfilePageClient } from "./profile-page-client";
import { ShopWorkspace } from "./shop-workspace";

interface HomeTabsWorkspaceProps {
  dataSource: DataSource;
  connectBaseUrl: string;
  discussionGroupUrl: string | null;
  feedbackFormUrl: string | null;
  authRequired: boolean;
}

export function HomeTabsWorkspace({
  dataSource,
  connectBaseUrl,
  discussionGroupUrl,
  feedbackFormUrl,
  authRequired,
}: HomeTabsWorkspaceProps) {
  const router = useRouter();
  const mainTab = useMainTab();
  const activeTab = mainTab?.activeTab ?? "shop";
  const setActiveTab = mainTab?.setActiveTab;

  useEffect(() => {
    const returnToParam = new URLSearchParams(window.location.search).get(
      "returnTo",
    );
    if (!returnToParam) return;
    const target = getFeishuLoginReturnTo(returnToParam);
    const targetTab = routeToMainTab(target);
    if (targetTab && setActiveTab) {
      setActiveTab(targetTab);
      window.history.replaceState(window.history.state, "", "/");
      return;
    }
    router.replace(target);
  }, [router, setActiveTab]);

  if (activeTab === "group") {
    return (
      <GroupOverviewClient
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
      />
    );
  }

  if (activeTab === "orders") {
    return (
      <Suspense fallback={null}>
        <OrdersPageClient
          dataSource={dataSource}
          connectBaseUrl={connectBaseUrl}
        />
      </Suspense>
    );
  }

  if (activeTab === "profile") {
    return (
      <ProfilePageClient
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        feedbackFormUrl={feedbackFormUrl}
        authRequired={authRequired}
      />
    );
  }

  return (
    <ShopWorkspace
      dataSource={dataSource}
      connectBaseUrl={connectBaseUrl}
      discussionGroupUrl={discussionGroupUrl}
      authRequired={authRequired}
    />
  );
}
