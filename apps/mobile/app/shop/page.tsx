import { ShopWorkspace } from "@/components/shop-workspace";
import { mobileAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export default function ShopPage() {
  return (
    <ShopWorkspace
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
      discussionGroupUrl={mobileAppConfig.shopDiscussionGroupUrl}
      authRequired={getServerAuthMode() === "required"}
    />
  );
}
