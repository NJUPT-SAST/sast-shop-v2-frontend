import { CachedErrandLobby } from "@/components/cached-errand-lobby";
import { mobileAppConfig } from "@/lib/app-config";

export default function ErrandDemandHallPage() {
  return (
    <CachedErrandLobby
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
    />
  );
}
