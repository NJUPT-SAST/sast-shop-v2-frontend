import { Suspense } from "react";
import { PublishSpotPageClient } from "@/components/publish-spot-page-client";
import { desktopAppConfig } from "@/lib/app-config";

export default function PublishSpotPage() {
  return (
    <Suspense fallback={null}>
      <PublishSpotPageClient
        dataSource={desktopAppConfig.dataSource}
        connectBaseUrl={desktopAppConfig.connectBaseUrl}
      />
    </Suspense>
  );
}
