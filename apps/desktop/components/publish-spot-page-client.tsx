"use client";

import { useSearchParams } from "next/navigation";
import type { DataSource } from "@sast-shop/api";
import { PublishSpotForm } from "@/components/publish-spot-form";

export function PublishSpotPageClient({
  dataSource,
  connectBaseUrl,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
}) {
  const searchParams = useSearchParams();
  const barcode = searchParams.get("barcode") ?? "";
  return (
    <PublishSpotForm
      key={barcode}
      dataSource={dataSource}
      connectBaseUrl={connectBaseUrl}
      initialBarcode={barcode}
    />
  );
}
