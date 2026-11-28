import { Suspense } from "react";
import { OrdersPageClient } from "@/components/orders-page-client";
import { mobileAppConfig } from "@/lib/app-config";

export default function OrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersPageClient
        dataSource={mobileAppConfig.dataSource}
        connectBaseUrl={mobileAppConfig.connectBaseUrl}
      />
    </Suspense>
  );
}
