import { GroupOverviewClient } from "@/components/group-overview-client";
import { desktopAppConfig } from "@/lib/app-config";

export default function GroupPage() {
  return (
    <GroupOverviewClient
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
    />
  );
}
