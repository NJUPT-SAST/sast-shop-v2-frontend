"use client";

import { useSearchParams } from "next/navigation";
import type { DataSource } from "@sast-shop/api";
import { CachedProductTemplates } from "@/components/cached-product-templates";

export function ProductTemplatesPageClient({
  dataSource,
  connectBaseUrl,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
}) {
  const searchParams = useSearchParams();
  return (
    <CachedProductTemplates
      dataSource={dataSource}
      connectBaseUrl={connectBaseUrl}
      requestedStoreId={searchParams.get("store") ?? undefined}
      requestedTemplateId={searchParams.get("edit") ?? undefined}
      prefillBarcode={searchParams.get("barcode") ?? ""}
      startCreating={searchParams.get("create") === "1"}
    />
  );
}
