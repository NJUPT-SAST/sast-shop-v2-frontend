"use client";

import { listSpotGoods, type DataSource } from "@sast-shop/api";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { LoadFailure } from "@/components/load-failure";
import { loadCurrentUser } from "@/lib/current-user";
import { SpotMarketplace } from "./spot-marketplace";

export function CachedSpotMarketplace({
  dataSource,
  connectBaseUrl,
  authRequired = false,
  refreshKey,
  query,
  onQueryChange,
  onCommitSearch,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  authRequired?: boolean;
  refreshKey?: string;
  query?: string;
  onQueryChange?: (query: string) => void;
  onCommitSearch?: (term: string) => void;
}) {
  const { data, error, refresh } = useCachedResource({
    cacheKey: JSON.stringify(["mobile:shop", dataSource, connectBaseUrl]),
    staleTime: 60_000,
    refreshKey,
    load: () =>
      listSpotGoods({ dataSource, connectBaseUrl, page: 1, pageSize: 20 }),
  });
  const currentUserResource = useCachedResource({
    cacheKey: `profile:user:${JSON.stringify([dataSource, connectBaseUrl, authRequired])}`,
    staleTime: Infinity,
    invalidateOnWrite: false,
    load: () => loadCurrentUser({ dataSource, connectBaseUrl }, authRequired),
  });
  if (!data) {
    if (error)
      return (
        <LoadFailure
          variant="page"
          title="商品加载失败"
          description="现货商品暂不可用，请稍后再试"
          onRetry={() => void refresh()}
        />
      );
    return (
      <div
        className="flex flex-1 flex-col gap-3"
        role="status"
        aria-label="正在加载商品"
      >
        {query === undefined ? (
          <div
            aria-hidden="true"
            className="-mx-4 -mt-1 bg-background/92 px-4 py-2 md:-mx-6 md:px-6"
          >
            <Skeleton className="h-10 w-full rounded-full md:h-9" />
          </div>
        ) : null}
        <div
          aria-hidden="true"
          className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="space-y-2 p-2.5">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
                <Skeleton className="h-5 w-16" />
                <div className="flex items-center justify-between pt-0.5">
                  <Skeleton className="h-3 w-2/5" />
                  <Skeleton className="h-3 w-8" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <>
      <SpotMarketplace
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        initialPage={data}
        currentUserId={currentUserResource.data?.id ?? null}
        error={null}
        query={query}
        onQueryChange={onQueryChange}
        onCommitSearch={onCommitSearch}
      />
      {error ? (
        <LoadFailure
          variant="compact"
          title="商品更新失败"
          description="正在显示上次加载的商品"
          onRetry={() => void refresh()}
        />
      ) : null}
    </>
  );
}
