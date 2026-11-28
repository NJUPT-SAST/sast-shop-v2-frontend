import { Suspense } from "react";
import { ProductTemplatesPageClient } from "@/components/product-templates-page-client";
import { desktopAppConfig } from "@/lib/app-config";

export default function ProductTemplatesPage() {
  return (
    <Suspense fallback={null}>
      <ProductTemplatesPageClient
        dataSource={desktopAppConfig.dataSource}
        connectBaseUrl={desktopAppConfig.connectBaseUrl}
      />
    </Suspense>
  );
}
