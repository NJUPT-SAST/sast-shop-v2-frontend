import { Suspense } from "react";
import { OrdersPageClient } from "@/components/orders-page-client";
import { desktopAppConfig } from "@/lib/app-config";

export default function OrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersPageClient
        dataSource={desktopAppConfig.dataSource}
        connectBaseUrl={desktopAppConfig.connectBaseUrl}
      />
    </Suspense>
  );
}
