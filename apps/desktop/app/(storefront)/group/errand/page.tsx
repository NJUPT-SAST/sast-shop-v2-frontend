import { CachedErrandLobby } from "@/components/cached-errand-lobby";
import { desktopAppConfig } from "@/lib/app-config";

export default function ErrandDemandHallPage() {
  return (
    <CachedErrandLobby
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
    />
  );
}
