import { randomUUID } from "node:crypto";
import { ShopWorkspace } from "@/components/shop-workspace";
import { mobileAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export default function ShopPage() {
  return (
    <ShopWorkspace
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
      discussionGroupUrl={mobileAppConfig.shopDiscussionGroupUrl}
      authRequired={getServerAuthMode() === "required"}
      refreshKey={randomUUID()}
    />
  );
}
