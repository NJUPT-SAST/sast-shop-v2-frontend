import { Suspense } from "react";
import { PublishSpotPageClient } from "@/components/publish-spot-page-client";
import { mobileAppConfig } from "@/lib/app-config";

export default function PublishSpotPage() {
  return (
    <Suspense fallback={null}>
      <PublishSpotPageClient
        dataSource={mobileAppConfig.dataSource}
        connectBaseUrl={mobileAppConfig.connectBaseUrl}
      />
    </Suspense>
  );
}
