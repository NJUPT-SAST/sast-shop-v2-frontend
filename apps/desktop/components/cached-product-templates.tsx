"use client";

import { useState } from "react";
import {
  listProductTemplatesPage,
  listStores,
  type DataSource,
  type ProductTemplate,
  type PageResult,
  type Store,
} from "@sast-shop/api";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { LoadFailure } from "@workspace/ui/components/load-failure";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { ProductTemplateManager } from "./product-template-manager";
import {
  readTemplateStoreId,
  resolveTemplateStoreId,
} from "@/lib/template-store-preference";

const emptyTemplatePage: PageResult<ProductTemplate> = {
  items: [],
  currentPage: 1,
  pageSize: 24,
  totalCount: 0,
  hasMore: false,
};

export function CachedProductTemplates({
  dataSource,
  connectBaseUrl,
  refreshKey,
  requestedStoreId,
  requestedTemplateId,
  prefillBarcode,
  startCreating,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  refreshKey?: string;
  requestedStoreId?: string;
  requestedTemplateId?: string;
  prefillBarcode: string;
  startCreating: boolean;
}) {
  const [rememberedStoreId] = useState(readTemplateStoreId);
  const cacheScope = JSON.stringify([dataSource, connectBaseUrl]);
  const storesResource = useCachedResource({
    cacheKey: `group:stores:${cacheScope}`,
    staleTime: 300_000,
    refreshKey,
    load: () => listStores({ dataSource, connectBaseUrl }),
  });
  if (!storesResource.data) {
    if (storesResource.error)
      return (
        <LoadFailure
          title="商品模板加载失败"
          description="商品模板暂不可用，请稍后再试"
          onRetry={() => void storesResource.refresh()}
        />
      );
    return <TemplatesPageSkeleton />;
  }
  const selectedStoreId = resolveTemplateStoreId(
    {
      stores: storesResource.data,
      requestedStoreId,
      fallbackStoreId: storesResource.data[0]?.id ?? null,
    },
    { getItem: () => rememberedStoreId },
  );
  return (
    <>
      <CachedTemplateList
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        refreshKey={refreshKey}
        stores={storesResource.data}
        selectedStoreId={selectedStoreId}
        requestedStoreId={requestedStoreId}
        requestedTemplateId={requestedTemplateId}
        prefillBarcode={prefillBarcode}
        startCreating={startCreating}
      />
      {storesResource.error ? (
        <LoadFailure
          variant="compact"
          title="店铺更新失败"
          description="正在显示上次加载的店铺"
          onRetry={() => void storesResource.refresh()}
        />
      ) : null}
    </>
  );
}

function CachedTemplateList({
  dataSource,
  connectBaseUrl,
  refreshKey,
  stores,
  selectedStoreId,
  requestedStoreId,
  requestedTemplateId,
  prefillBarcode,
  startCreating,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  refreshKey?: string;
  stores: Store[];
  selectedStoreId: string | null;
  requestedStoreId?: string;
  requestedTemplateId?: string;
  prefillBarcode: string;
  startCreating: boolean;
}) {
  const { data, error, refresh } = useCachedResource({
    cacheKey: JSON.stringify([
      "desktop:templates:list",
      dataSource,
      connectBaseUrl,
      selectedStoreId,
    ]),
    staleTime: 300_000,
    refreshKey,
    load: () =>
      selectedStoreId
        ? listProductTemplatesPage({
            dataSource,
            connectBaseUrl,
            storeId: selectedStoreId,
            page: 1,
            pageSize: emptyTemplatePage.pageSize,
          })
        : Promise.resolve(emptyTemplatePage),
  });
  if (!data) {
    if (error)
      return (
        <LoadFailure
          title="商品模板加载失败"
          description="商品模板暂不可用，请稍后再试"
          onRetry={() => void refresh()}
        />
      );
    return <TemplatesPageSkeleton />;
  }
  return (
    <>
      <ProductTemplateManager
        key={[selectedStoreId ?? "none", startCreating, prefillBarcode].join(
          ":",
        )}
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        stores={stores}
        initialPage={data}
        selectedStoreId={selectedStoreId}
        requestedStoreId={requestedStoreId}
        requestedTemplateId={requestedTemplateId}
        prefillBarcode={prefillBarcode}
        startCreating={startCreating}
        error={null}
        onRetry={() => void refresh()}
      />
      {error ? (
        <LoadFailure
          variant="compact"
          title="模板更新失败"
          description="正在显示上次加载的商品模板"
          onRetry={() => void refresh()}
        />
      ) : null}
    </>
  );
}

function TemplatesPageSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="正在加载商品模板">
      <div
        aria-hidden="true"
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <Skeleton className="h-9 w-28" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-md" />
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3"
      >
        <div className="space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-9 w-full rounded-full" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="flex gap-3.5 rounded-xl border bg-card p-4"
          >
            <Skeleton className="size-16 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-3/5" />
                <div className="flex gap-1.5">
                  <Skeleton className="size-7 rounded-md" />
                  <Skeleton className="size-7 rounded-md" />
                </div>
              </div>
              <Skeleton className="h-4 w-4/5" />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-4 w-28" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
