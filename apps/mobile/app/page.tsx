import { HomeTabsWorkspace } from "@/components/home-tabs-workspace";
import { mobileAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export default function Home() {
  return (
    <HomeTabsWorkspace
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
      discussionGroupUrl={mobileAppConfig.shopDiscussionGroupUrl}
      feedbackFormUrl={mobileAppConfig.feedbackFormUrl}
      authRequired={getServerAuthMode() === "required"}
    />
  );
}
