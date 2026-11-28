import { randomUUID } from "node:crypto";
import { ShopWorkspace } from "@/components/shop-workspace";
import { desktopAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export default function ShopPage() {
  return (
    <ShopWorkspace
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
      discussionGroupUrl={desktopAppConfig.shopDiscussionGroupUrl}
      authRequired={getServerAuthMode() === "required"}
      refreshKey={randomUUID()}
    />
  );
}
