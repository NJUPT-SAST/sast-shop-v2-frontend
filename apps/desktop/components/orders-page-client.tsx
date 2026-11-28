"use client";

import { useSearchParams } from "next/navigation";
import type { DataSource } from "@sast-shop/api";
import { CachedOrdersView } from "@/components/cached-orders-view";
import { getOrderFiltersFromParams } from "@/lib/order-filters";

export function OrdersPageClient({
  dataSource,
  connectBaseUrl,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
}) {
  const searchParams = useSearchParams();
  const initialFilters = getOrderFiltersFromParams(
    new URLSearchParams(searchParams.toString()),
  );
  return (
    <CachedOrdersView
      dataSource={dataSource}
      connectBaseUrl={connectBaseUrl}
      initialFilters={initialFilters}
    />
  );
}
