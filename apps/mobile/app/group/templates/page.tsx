import { Suspense } from "react";
import { ProductTemplatesPageClient } from "@/components/product-templates-page-client";
import { mobileAppConfig } from "@/lib/app-config";

export default function ProductTemplatesPage() {
  return (
    <Suspense fallback={null}>
      <ProductTemplatesPageClient
        dataSource={mobileAppConfig.dataSource}
        connectBaseUrl={mobileAppConfig.connectBaseUrl}
      />
    </Suspense>
  );
}
