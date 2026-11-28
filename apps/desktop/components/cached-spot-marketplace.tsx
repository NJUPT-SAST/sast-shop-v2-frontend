"use client";

import { listSpotGoods, type DataSource } from "@sast-shop/api";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { LoadFailure } from "@workspace/ui/components/load-failure";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { loadCurrentUser } from "@/lib/current-user";
import { SpotMarketplace } from "./spot-marketplace";

export function CachedSpotMarketplace({
  dataSource,
  connectBaseUrl,
  authRequired = false,
  refreshKey,
  query,
  onQueryChange,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  authRequired?: boolean;
  refreshKey: string;
  query?: string;
  onQueryChange?: (next: string) => void;
}) {
  const { data, error, refresh } = useCachedResource({
    cacheKey: JSON.stringify(["desktop:shop", dataSource, connectBaseUrl]),
    staleTime: 60_000,
    refreshKey,
    load: () =>
      listSpotGoods({ dataSource, connectBaseUrl, page: 1, pageSize: 24 }),
  });
  const currentUserResource = useCachedResource({
    cacheKey: `profile:user:${JSON.stringify([dataSource, connectBaseUrl, authRequired])}`,
    staleTime: Infinity,
    invalidateOnWrite: false,
    refreshKey,
    load: () => loadCurrentUser({ dataSource, connectBaseUrl }, authRequired),
  });
  if (!data) {
    if (error)
      return (
        <LoadFailure
          title="商品加载失败"
          description="现货商品暂不可用，请稍后再试"
          onRetry={() => void refresh()}
        />
      );
    return (
      <div
        className="grid grid-cols-2 gap-4 xl:grid-cols-3"
        role="status"
        aria-label="正在加载商品"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <Skeleton className="aspect-[4/3] w-full rounded-none" />
            <div className="space-y-3 px-4 pt-3.5 pb-3.5">
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-6 w-20" />
              <div className="flex items-center justify-between pt-1">
                <Skeleton className="h-3.5 w-2/5" />
                <Skeleton className="h-3.5 w-10" />
              </div>
            </div>
          </div>
        ))}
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
        query={query}
        onQueryChange={onQueryChange}
        error={null}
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
