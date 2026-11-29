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
  if (!storesResource.data && storesResource.error) {
    return (
      <LoadFailure
        title="商品模板加载失败"
        description="商品模板暂不可用，请稍后再试"
        onRetry={() => void storesResource.refresh()}
      />
    );
  }
  const stores = storesResource.data ?? [];
  const storesLoading = !storesResource.data;
  const selectedStoreId = storesResource.data
    ? resolveTemplateStoreId(
        {
          stores: storesResource.data,
          requestedStoreId,
          fallbackStoreId: storesResource.data[0]?.id ?? null,
        },
        { getItem: () => rememberedStoreId },
      )
    : null;
  return (
    <>
      <CachedTemplateList
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        refreshKey={refreshKey}
        stores={stores}
        storesLoading={storesLoading}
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
  storesLoading,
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
  storesLoading: boolean;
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
  return (
    <>
      <ProductTemplateManager
        key={[
          startCreating,
          prefillBarcode,
          startCreating ? selectedStoreId : "list",
        ].join(":")}
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        stores={stores}
        storesLoading={storesLoading}
        initialPage={data ?? emptyTemplatePage}
        selectedStoreId={selectedStoreId}
        requestedStoreId={requestedStoreId}
        requestedTemplateId={requestedTemplateId}
        prefillBarcode={prefillBarcode}
        startCreating={startCreating}
        templatesLoading={
          storesLoading || Boolean(selectedStoreId && !data && !error)
        }
        error={error && !data ? "商品模板暂不可用，请稍后再试" : null}
        onRetry={() => void refresh()}
      />
      {error && data ? (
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
