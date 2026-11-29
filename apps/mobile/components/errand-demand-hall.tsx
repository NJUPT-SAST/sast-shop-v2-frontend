"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrandIllustration } from "@/components/brand-illustration";
import { useRouter } from "next/navigation";
import { RiArrowRightSLine, RiStore2Line, RiUser3Line } from "@remixicon/react";
import {
  listErrandDemandStoresPage,
  type DataSource,
  type ErrandDemandStoreSummary,
  type PageResult,
} from "@sast-shop/api";
import Link from "@/components/mobile-link";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Empty } from "@workspace/ui/components/empty";
import { InfiniteListStatus } from "@/components/infinite-list-status";
import { SearchInput } from "@workspace/ui/components/search-input";
import { StickySearchBar } from "@/components/sticky-search-bar";
import { LoadFailure } from "@/components/load-failure";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useInfinitePage } from "@workspace/ui/hooks/use-infinite-page";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";

import { formatErrandDisplayPrice } from "@/lib/errand-display";
import { sanitizeImageSrc } from "@/lib/image-src";
import { isValidRouteId } from "@/lib/route-id";

type ErrandDemandHallProps = {
  dataSource: DataSource;
  connectBaseUrl: string;
  initialPage: PageResult<ErrandDemandStoreSummary>;
  loading?: boolean;
  error: string | null;
  onRetry?: () => void;
};

const updatedAtFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function ErrandDemandHall({
  dataSource,
  connectBaseUrl,
  initialPage,
  loading = false,
  error,
  onRetry,
}: ErrandDemandHallProps) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const storeName = keyword.trim();
  const hasKeyword = Boolean(storeName);
  const [debouncedStoreName, setDebouncedStoreName] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedStoreName(storeName),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [storeName]);
  const search = useCachedResource({
    cacheKey: JSON.stringify([
      "mobile:errand-lobby-search",
      dataSource,
      connectBaseUrl,
      initialPage.pageSize,
      debouncedStoreName,
    ]),
    staleTime: 30_000,
    refreshKey: initialPage,
    enabled: Boolean(debouncedStoreName),
    load: () =>
      listErrandDemandStoresPage({
        dataSource,
        connectBaseUrl,
        page: 1,
        pageSize: initialPage.pageSize,
        storeName: debouncedStoreName,
      }),
  });
  const searching =
    hasKeyword &&
    (storeName !== debouncedStoreName || (!search.data && !search.error));
  const searchError =
    storeName === debouncedStoreName && hasKeyword && search.error
      ? "搜索暂不可用，请稍后重试"
      : null;
  const displayError = hasKeyword ? searchError : error;
  const resultPage = hasKeyword ? search.data : initialPage;
  const firstPage = useMemo(
    () =>
      !searching && resultPage
        ? resultPage
        : {
            items: [],
            currentPage: 1,
            pageSize: initialPage.pageSize,
            totalCount: 0,
            hasMore: false,
          },
    [initialPage.pageSize, resultPage, searching],
  );
  const effectiveStoreName = hasKeyword ? debouncedStoreName : "";
  const loadPage = useCallback(
    (page: number) =>
      listErrandDemandStoresPage({
        dataSource,
        connectBaseUrl,
        page,
        pageSize: initialPage.pageSize,
        storeName: effectiveStoreName,
      }),
    [connectBaseUrl, dataSource, initialPage.pageSize, effectiveStoreName],
  );
  const {
    items: demands,
    currentPage,
    loadingMore,
    loadMoreError,
    hasMore,
    totalCount,
    loadMore,
  } = useInfinitePage({
    initialPage: firstPage,
    loadPage,
    getKey: getDemandKey,
    identity: JSON.stringify([dataSource, connectBaseUrl, effectiveStoreName]),
  });

  return (
    <div className="flex flex-1 flex-col gap-3 pb-6 pt-4">
      <section>
        <h1 className="text-xl font-semibold leading-7 md:text-2xl">
          跑腿采购大厅
        </h1>
      </section>

      <StickySearchBar>
        <SearchInput
          aria-label="搜索店铺名称"
          ref={searchInputRef}
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
          }}
          onClear={() => {
            setKeyword("");
            searchInputRef.current?.focus();
          }}
          placeholder="搜索店铺名称"
        />
      </StickySearchBar>

      {displayError ? (
        <LoadFailure
          variant="page"
          title="跑腿需求加载失败"
          description={displayError}
          onRetry={() => {
            if (hasKeyword) void search.refresh();
            else if (onRetry) onRetry();
            else router.refresh();
          }}
        />
      ) : loading || searching ? (
        <DemandLoadingSkeletons
          label={
            loading && !searching ? "跑腿大厅加载中" : "正在加载更多跑腿需求"
          }
        />
      ) : demands.length > 0 ? (
        <section className="flex flex-col gap-3">
          {demands.map((demand) => (
            <DemandCard key={demand.storeId} demand={demand} />
          ))}
        </section>
      ) : !loadingMore && !hasMore ? (
        <Empty
          className="flex-1"
          illustration={
            !hasKeyword ? (
              <BrandIllustration name="errand-empty" size={128} />
            ) : (
              <BrandIllustration name="search-empty" size={112} />
            )
          }
          title={hasKeyword ? "没有匹配的店铺需求" : "暂无待接单需求"}
          action={
            hasKeyword ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setKeyword("");
                  window.requestAnimationFrame(() =>
                    searchInputRef.current?.focus(),
                  );
                }}
              >
                清空搜索
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {!displayError && !loading && !searching ? (
        <InfiniteListStatus
          hasMore={hasMore}
          loading={loadingMore}
          error={loadMoreError}
          hasItems={totalCount > 0}
          showEndMessage={currentPage > 1}
          onLoadMore={() => void loadMore()}
          loadingFallback={<DemandLoadingSkeletons />}
          endMessageClassName="pt-6"
        />
      ) : null}
    </div>
  );
}

function DemandLoadingSkeletons({
  label = "正在加载更多跑腿需求",
}: {
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-label={label}>
      {Array.from({ length: 2 }, (_, index) => (
        <Card key={index} aria-hidden="true">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-3/5" />
                <Skeleton className="h-4 w-2/5" />
              </div>
            </div>
            <Skeleton className="h-5 w-16" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Skeleton className="h-7 w-24 rounded-md" />
              <Skeleton className="h-7 w-20 rounded-md" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="ml-auto size-5" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function getDemandKey(demand: ErrandDemandStoreSummary) {
  return demand.storeId;
}

function DemandCard({ demand }: { demand: ErrandDemandStoreSummary }) {
  const goodsSubtotal = demand.totalOriginUnitPriceCents;
  const serviceFee = demand.totalServiceFeeCents;
  const total = goodsSubtotal + serviceFee;
  const updatedLabel = formatUpdatedAt(demand.updatedAt);
  const card = (
    <Card className="rounded-lg transition-colors hover:border-primary/40">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <RiStore2Line className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <CardTitle className="truncate text-base leading-6">
              {demand.storeName}
            </CardTitle>
            {updatedLabel ? (
              <p className="text-xs leading-5 tabular-nums text-muted-foreground">
                {updatedLabel}
              </p>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-xs leading-5 text-muted-foreground">预估合计</p>
          <p className="text-lg font-semibold leading-6 tabular-nums text-primary">
            {formatErrandDisplayPrice(total)}
          </p>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary" className="tabular-nums text-primary">
            商品小计 {formatErrandDisplayPrice(goodsSubtotal)}
          </Badge>
          <Badge variant="muted" className="tabular-nums text-service-fee">
            跑腿费 {formatErrandDisplayPrice(serviceFee)}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <ParticipantAvatars avatars={demand.participantAvatars} />
            <span className="truncate text-sm tabular-nums text-muted-foreground">
              {demand.participantAvatars.length > 0
                ? `${demand.participantAvatars.length} 人参与`
                : "暂无参与人"}
            </span>
          </div>

          {isValidRouteId(demand.storeId) ? (
            <RiArrowRightSLine
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          ) : null}
        </div>
      </CardContent>
    </Card>
  );

  if (!isValidRouteId(demand.storeId)) {
    return <div className="rounded-lg opacity-70">{card}</div>;
  }

  return (
    <Link
      href={`/group/errand/${demand.storeId}`}
      prefetch={false}
      className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {card}
    </Link>
  );
}

function ParticipantAvatars({ avatars }: { avatars: string[] }) {
  const visibleAvatars = avatars.slice(0, 3);

  if (visibleAvatars.length === 0) {
    return null;
  }

  return (
    <div className="flex -space-x-2" aria-hidden="true">
      {visibleAvatars.map((avatar, index) => (
        <Avatar
          key={`${avatar}-${index}`}
          className="size-7 border-2 border-card"
        >
          <AvatarImage src={sanitizeImageSrc(avatar) ?? undefined} alt="" />
          <AvatarFallback>
            <RiUser3Line className="size-3.5" aria-hidden="true" />
          </AvatarFallback>
        </Avatar>
      ))}
      {avatars.length > 3 ? (
        <span className="flex size-7 items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-medium tabular-nums text-muted-foreground">
          +{avatars.length - 3}
        </span>
      ) : null}
    </div>
  );
}

function formatUpdatedAt(value: string | null): string | null {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return `更新于 ${updatedAtFormatter.format(date)}`;
}
