"use client";

import { listErrandDemandStoresPage, type DataSource } from "@sast-shop/api";
import { LoadFailure } from "@/components/load-failure";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";

import { ErrandDemandHall } from "@/components/errand-demand-hall";

const emptyPage = {
  items: [],
  currentPage: 1,
  pageSize: 20,
  totalCount: 0,
  hasMore: false,
};
const failureMessage = "跑腿需求暂不可用，请稍后再试";

export function CachedErrandLobby({
  dataSource,
  connectBaseUrl,
  refreshKey,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  refreshKey?: string;
}) {
  const { data, error, refresh } = useCachedResource({
    cacheKey: `mobile:errand-lobby:${dataSource}:${connectBaseUrl}`,
    load: () =>
      listErrandDemandStoresPage({
        dataSource,
        connectBaseUrl,
        page: 1,
        pageSize: emptyPage.pageSize,
      }),
    staleTime: 30_000,
    refreshKey,
  });

  return (
    <>
      <ErrandDemandHall
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        initialPage={data ?? emptyPage}
        loading={!data && !error}
        error={!data && error ? failureMessage : null}
        onRetry={() => void refresh()}
      />
      {data && error ? (
        <LoadFailure
          variant="compact"
          title="跑腿需求更新失败"
          description="当前显示上次加载的需求，请重试更新"
          onRetry={() => void refresh()}
        />
      ) : null}
    </>
  );
}
