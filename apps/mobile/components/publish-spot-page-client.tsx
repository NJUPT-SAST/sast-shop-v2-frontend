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
  const entry = searchParams.get("entry") ?? undefined;
  const barcode = searchParams.get("barcode") ?? "";
  return (
    <PublishSpotForm
      key={`${entry}:${barcode}`}
      dataSource={dataSource}
      connectBaseUrl={connectBaseUrl}
      entry={entry === "scan" ? "scan" : "manual"}
      initialBarcode={barcode}
    />
  );
}
