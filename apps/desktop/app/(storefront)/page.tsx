import { HomeTabsWorkspace } from "@/components/home-tabs-workspace";
import { desktopAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export default function Home() {
  return (
    <HomeTabsWorkspace
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
      discussionGroupUrl={desktopAppConfig.shopDiscussionGroupUrl}
      feedbackFormUrl={desktopAppConfig.feedbackFormUrl}
      authRequired={getServerAuthMode() === "required"}
    />
  );
}
