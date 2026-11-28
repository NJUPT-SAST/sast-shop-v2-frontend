import { GroupOverviewClient } from "@/components/group-overview-client";
import { mobileAppConfig } from "@/lib/app-config";

export default function GroupPage() {
  return (
    <GroupOverviewClient
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
    />
  );
}
