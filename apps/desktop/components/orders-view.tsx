"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  RiArrowRightSLine,
  RiEditLine,
  RiFileList3Line,
} from "@remixicon/react";
import {
  cancelErrandDemand,
  getBuyerErrandOrderDetail,
  listBuyerErrandOrdersPage,
  listErrandTasksPage,
  listSpotOrdersPage,
  BuyerErrandOrder,
  type BuyerErrandOrderStatusFilter,
  type DataSource,
  ErrandTaskBrief,
  type ErrandTaskStatusFilter,
  type PageResult,
  SpotOrder,
  type SpotOrderStatusValue,
} from "@sast-shop/api";
import { formatPrice } from "@sast-shop/domain";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Empty } from "@workspace/ui/components/empty";
import { InfiniteListStatus } from "@workspace/ui/components/infinite-list-status";
import { LoadFailure } from "@workspace/ui/components/load-failure";
import { SearchInput } from "@workspace/ui/components/search-input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@workspace/ui/components/item";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { useInfinitePage } from "@workspace/ui/hooks/use-infinite-page";
import {
  DisplayTabBar,
  DisplayTabPanel,
  type DisplayTabOption,
} from "@workspace/ui/components/display-tabs";
import { SegmentedControl } from "@workspace/ui/components/segmented-control";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group";

import {
  DEFAULT_REMEMBERED_ORDER_VIEWS,
  getOrderFiltersFromParams,
  getStatusBadgeVariant,
  getStatusLabel,
  getStatusOptions,
  getViewOptions,
  matchesOrderStatus,
  orderTypeOptions,
  updateOrderFilterParams,
  type OrderFilters,
  type OrderStatus,
  type OrderType,
  type OrderView,
  type RememberedOrderViews,
  type RenderableOrderStatus,
} from "@/lib/order-filters";
import { useTransactionAgreement } from "./transaction-agreement-provider";
import { parsePositiveInt64RouteId } from "@/lib/route-id";
import { ManagedImage } from "./managed-image";
import { toast } from "sonner";

type RenderableOrder = {
  id: string;
  orderNo: string | null;
  type: OrderType;
  view: OrderView;
  title: string;
  store: string | null;
  status: RenderableOrderStatus;
  amount: number | null;
  summary: string;
  imageUrls: string[];
  unitPriceCents: number | null;
  quantity: number | null;
  itemCount: number;
  createdAt: string | null;
  href: string | null;
  modifyHref: string | null;
  cancelDemandId: string | null;
  lifecycleRound?: string;
  isExpired: boolean;
};

const DESKTOP_ORDER_TABS: readonly DisplayTabOption<OrderType>[] =
  orderTypeOptions;

const orderDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

type OrdersViewProps = {
  dataSource: DataSource;
  connectBaseUrl: string;
  initialFilters: OrderFilters;
  onRetry?: () => void;
  spotBuyerPage: PageResult<SpotOrder>;
  spotSellerPage: PageResult<SpotOrder>;
  buyerErrandPage: PageResult<BuyerErrandOrder>;
  errandTaskPage: PageResult<ErrandTaskBrief>;
  initialLoading?: Partial<OrdersViewProps["errors"]>;
  errors: {
    spotBuyer: boolean;
    spotSeller: boolean;
    errandParticipant: boolean;
    errandCaptain: boolean;
  };
};

export function OrdersView({
  dataSource,
  connectBaseUrl,
  initialFilters,
  spotBuyerPage,
  spotSellerPage,
  buyerErrandPage,
  errandTaskPage,
  errors,
  initialLoading,
  onRetry,
}: OrdersViewProps) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const pathname = usePathname();
  const [filters, setFilters] = useState(initialFilters);
  const [rememberedViews, setRememberedViews] = useState<RememberedOrderViews>(
    () => rememberView(DEFAULT_REMEMBERED_ORDER_VIEWS, initialFilters),
  );
  const [cancelDemandId, setCancelDemandId] = useState<string | null>(null);
  const cancelRound = useRef<string>("1");
  const [cancelling, setCancelling] = useState(false);
  const [lockedCancelDemandId, setLockedCancelDemandId] = useState<
    string | null
  >(null);
  const [verifiedCancelledDemandId, setVerifiedCancelledDemandId] = useState<
    string | null
  >(null);
  const [checkingCancel, setCheckingCancel] = useState(false);
  const cancellingRef = useRef(false);
  const checkingCancelRef = useRef(false);
  const searchTimerRef = useRef<number | null>(null);
  const pendingSearchHrefRef = useRef<string | null>(null);
  const loadSpotBuyerPage = useCallback(
    (page: number) =>
      listSpotOrdersPage({
        dataSource,
        connectBaseUrl,
        perspective: "purchaser",
        page,
        pageSize: spotBuyerPage.pageSize,
      }),
    [connectBaseUrl, dataSource, spotBuyerPage.pageSize],
  );
  const loadSpotSellerPage = useCallback(
    (page: number) =>
      listSpotOrdersPage({
        dataSource,
        connectBaseUrl,
        perspective: "seller",
        page,
        pageSize: spotSellerPage.pageSize,
      }),
    [connectBaseUrl, dataSource, spotSellerPage.pageSize],
  );
  const loadBuyerErrandPage = useCallback(
    (page: number) =>
      listBuyerErrandOrdersPage({
        dataSource,
        connectBaseUrl,
        page,
        pageSize: buyerErrandPage.pageSize,
      }),
    [buyerErrandPage.pageSize, connectBaseUrl, dataSource],
  );
  const loadErrandTaskPage = useCallback(
    (page: number) =>
      listErrandTasksPage({
        dataSource,
        connectBaseUrl,
        page,
        pageSize: errandTaskPage.pageSize,
      }),
    [connectBaseUrl, dataSource, errandTaskPage.pageSize],
  );
  const spotBuyerFeed = useInfinitePage({
    initialPage: spotBuyerPage,
    loadPage: loadSpotBuyerPage,
    getKey: getOrderKey,
    identity: `${dataSource}:${connectBaseUrl}:spot:buyer`,
  });
  const spotSellerFeed = useInfinitePage({
    initialPage: spotSellerPage,
    loadPage: loadSpotSellerPage,
    getKey: getOrderKey,
    identity: `${dataSource}:${connectBaseUrl}:spot:seller`,
  });
  const buyerErrandFeed = useInfinitePage({
    initialPage: buyerErrandPage,
    loadPage: loadBuyerErrandPage,
    getKey: getOrderKey,
    identity: `${dataSource}:${connectBaseUrl}:errand:participant`,
  });
  const errandTaskFeed = useInfinitePage({
    initialPage: errandTaskPage,
    loadPage: loadErrandTaskPage,
    getKey: getOrderKey,
    identity: `${dataSource}:${connectBaseUrl}:errand:captain`,
  });
  const orders = useMemo(
    () => [
      ...spotBuyerFeed.items.map((order) => mapSpotOrder(order, "buyer")),
      ...spotSellerFeed.items.map((order) => mapSpotOrder(order, "seller")),
      ...buyerErrandFeed.items.map(mapBuyerErrandOrder),
      ...errandTaskFeed.items.map(mapErrandTask),
    ],
    [
      buyerErrandFeed.items,
      errandTaskFeed.items,
      spotBuyerFeed.items,
      spotSellerFeed.items,
    ],
  );
  const filtered = useMemo(
    () => filterOrders(orders, filters),
    [filters, orders],
  );
  const hasError = getCurrentError(filters, errors);
  const currentLoading = getCurrentError(filters, {
    spotBuyer: false,
    spotSeller: false,
    errandParticipant: false,
    errandCaptain: false,
    ...initialLoading,
  });
  const currentFeed =
    filters.type === "spot"
      ? filters.view === "seller"
        ? spotSellerFeed
        : spotBuyerFeed
      : filters.view === "captain"
        ? errandTaskFeed
        : buyerErrandFeed;
  const cancelLockActive =
    lockedCancelDemandId !== null &&
    buyerErrandFeed.items.some(
      (item) => item.id === lockedCancelDemandId && item.status === "open",
    );
  const normalizedSearchQuery = filters.query.trim();
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(
    normalizedSearchQuery,
  );
  useEffect(() => {
    if (!normalizedSearchQuery) {
      return;
    }
    const timer = window.setTimeout(
      () => setDebouncedSearchQuery(normalizedSearchQuery),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [normalizedSearchQuery]);
  const effectiveSearchQuery = normalizedSearchQuery
    ? debouncedSearchQuery
    : "";
  const isServerSearchActive = Boolean(
    normalizedSearchQuery && effectiveSearchQuery === normalizedSearchQuery,
  );
  const searchPageSize =
    filters.type === "spot"
      ? filters.view === "seller"
        ? spotSellerPage.pageSize
        : spotBuyerPage.pageSize
      : filters.view === "captain"
        ? errandTaskPage.pageSize
        : buyerErrandPage.pageSize;
  const loadSearchOrderPage = useCallback(
    async (page: number): Promise<PageResult<RenderableOrder>> => {
      if (filters.type === "spot") {
        const spotStatus: SpotOrderStatusValue | undefined =
          filters.status === "all"
            ? undefined
            : filters.status === "processing"
              ? "paid"
              : (filters.status as SpotOrderStatusValue);
        const result = await listSpotOrdersPage({
          dataSource,
          connectBaseUrl,
          perspective: filters.view === "seller" ? "seller" : "purchaser",
          status: spotStatus,
          keyword: effectiveSearchQuery,
          page,
          pageSize: searchPageSize,
        });
        return {
          ...result,
          items: result.items.map((order) =>
            mapSpotOrder(order, filters.view === "seller" ? "seller" : "buyer"),
          ),
        };
      }
      if (filters.view === "captain") {
        const taskStatus: ErrandTaskStatusFilter | undefined =
          filters.status === "all"
            ? undefined
            : (filters.status as ErrandTaskStatusFilter);
        const result = await listErrandTasksPage({
          dataSource,
          connectBaseUrl,
          status: taskStatus,
          keyword: effectiveSearchQuery,
          page,
          pageSize: searchPageSize,
        });
        return {
          ...result,
          items: result.items.map(mapErrandTask),
        };
      }
      const demandStatus: BuyerErrandOrderStatusFilter | undefined =
        filters.status === "all"
          ? undefined
          : (filters.status as BuyerErrandOrderStatusFilter);
      const result = await listBuyerErrandOrdersPage({
        dataSource,
        connectBaseUrl,
        status: demandStatus,
        keyword: effectiveSearchQuery,
        page,
        pageSize: searchPageSize,
      });
      return {
        ...result,
        items: result.items.map(mapBuyerErrandOrder),
      };
    },
    [
      connectBaseUrl,
      dataSource,
      effectiveSearchQuery,
      filters.status,
      filters.type,
      filters.view,
      searchPageSize,
    ],
  );
  const searchCacheKey = JSON.stringify([
    "desktop:orders:search",
    dataSource,
    connectBaseUrl,
    filters.type,
    filters.view,
    filters.status,
    effectiveSearchQuery,
    searchPageSize,
  ]);
  const searchResource = useCachedResource({
    cacheKey: searchCacheKey,
    staleTime: 15_000,
    enabled: isServerSearchActive,
    load: () => loadSearchOrderPage(1),
  });
  const emptySearchPage = useMemo<PageResult<RenderableOrder>>(
    () => ({
      items: [],
      currentPage: 1,
      pageSize: searchPageSize,
      totalCount: 0,
      hasMore: false,
    }),
    [searchPageSize],
  );
  const searchFeed = useInfinitePage({
    initialPage: searchResource.data ?? emptySearchPage,
    loadPage: loadSearchOrderPage,
    getKey: getOrderKey,
    identity: searchCacheKey,
  });
  const displayedOrders = isServerSearchActive ? searchFeed.items : filtered;
  const activeFeed = isServerSearchActive ? searchFeed : currentFeed;
  const activeError = isServerSearchActive
    ? Boolean(searchResource.error && !searchResource.data)
    : hasError;
  const activeLoading = isServerSearchActive
    ? !searchResource.data && !searchResource.error
    : currentLoading;
  const {
    hasMore: currentFeedHasMore,
    loadingMore: currentFeedLoadingMore,
    loadMoreError: currentFeedLoadMoreError,
    loadMore: loadMoreCurrentFeed,
  } = currentFeed;

  const initialFiltersKey = JSON.stringify([
    initialFilters.type,
    initialFilters.view,
    initialFilters.status,
    initialFilters.query,
  ]);
  const prevInitialFiltersKeyRef = useRef(initialFiltersKey);
  const lastLocalFiltersKeyRef = useRef<string | null>(null);
  const autoLoadCountRef = useRef<{ key: string; count: number }>({
    key: "",
    count: 0,
  });

  useEffect(() => {
    if (prevInitialFiltersKeyRef.current === initialFiltersKey) return;
    prevInitialFiltersKeyRef.current = initialFiltersKey;
    if (lastLocalFiltersKeyRef.current === initialFiltersKey) {
      lastLocalFiltersKeyRef.current = null;
      return;
    }
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    pendingSearchHrefRef.current = null;
    setFilters(initialFilters);
    setRememberedViews((current) => rememberView(current, initialFilters));
  }, [initialFilters, initialFiltersKey]);

  useEffect(() => {
    const trimmedQuery = filters.query.trim();
    const shouldFillEmptyFilter = filtered.length === 0;
    const autoLoadKey = `${filters.type}:${filters.view}:${filters.status}:${trimmedQuery}`;

    if (autoLoadCountRef.current.key !== autoLoadKey) {
      autoLoadCountRef.current = { key: autoLoadKey, count: 0 };
    }

    if (
      trimmedQuery.length > 0 ||
      !shouldFillEmptyFilter ||
      !currentFeedHasMore ||
      currentFeedLoadingMore ||
      currentFeedLoadMoreError ||
      autoLoadCountRef.current.count >= 5
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      autoLoadCountRef.current.count += 1;
      void loadMoreCurrentFeed();
    }, 150);

    return () => window.clearTimeout(timer);
  }, [
    currentFeedHasMore,
    currentFeedLoadMoreError,
    currentFeedLoadingMore,
    filtered.length,
    filters.query,
    filters.status,
    filters.type,
    filters.view,
    loadMoreCurrentFeed,
  ]);

  useEffect(() => {
    const synchronize = () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      pendingSearchHrefRef.current = null;
      const next = getOrderFiltersFromParams(
        new URLSearchParams(window.location.search),
      );
      setFilters(next);
      setRememberedViews((current) => rememberView(current, next));
    };
    window.addEventListener("popstate", synchronize);
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
      window.removeEventListener("popstate", synchronize);
    };
  }, []);

  function update(updates: {
    type?: OrderType;
    view?: OrderView;
    status?: OrderStatus;
    q?: string;
  }) {
    const nextRemembered = updates.view
      ? rememberView(rememberedViews, { ...filters, view: updates.view })
      : rememberedViews;
    const currentParams = updateOrderFilterParams(
      new URLSearchParams(window.location.search),
      {
        type: filters.type,
        view: filters.view,
        status: filters.status,
        q: filters.query,
        rememberedViews,
      },
    );
    const params = updateOrderFilterParams(currentParams, {
      ...updates,
      rememberedViews: nextRemembered,
    });
    const nextFilters = getOrderFiltersFromParams(params);
    setFilters(nextFilters);
    setRememberedViews(rememberView(nextRemembered, nextFilters));
    const nextHref = params.size ? `${pathname}?${params}` : pathname;
    const onlySearchChanged =
      updates.q !== undefined &&
      updates.type === undefined &&
      updates.view === undefined &&
      updates.status === undefined;

    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    if (onlySearchChanged) {
      pendingSearchHrefRef.current = nextHref;
      searchTimerRef.current = window.setTimeout(flushSearchRoute, 250);
      return;
    }

    pendingSearchHrefRef.current = null;
    lastLocalFiltersKeyRef.current = JSON.stringify([
      nextFilters.type,
      nextFilters.view,
      nextFilters.status,
      nextFilters.query,
    ]);
    if (pathname !== "/") {
      window.history.replaceState(window.history.state, "", nextHref);
    }
  }

  function flushSearchRoute() {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    const nextHref = pendingSearchHrefRef.current;
    pendingSearchHrefRef.current = null;
    if (nextHref) {
      const searchString = nextHref.includes("?")
        ? nextHref.slice(nextHref.indexOf("?") + 1)
        : "";
      const parsedFilters = getOrderFiltersFromParams(
        new URLSearchParams(searchString),
      );
      lastLocalFiltersKeyRef.current = JSON.stringify([
        parsedFilters.type,
        parsedFilters.view,
        parsedFilters.status,
        parsedFilters.query,
      ]);
      if (pathname !== "/") {
        window.history.replaceState(window.history.state, "", nextHref);
      }
    }
  }

  async function confirmCancelDemand() {
    if (!cancelDemandId || cancellingRef.current || cancelLockActive) return;
    const demandId = cancelDemandId;
    const lifecycleRound = cancelRound.current;
    if (!(await ensureAgreement(() => setCancelDemandId(null)))) return;
    if (cancellingRef.current) return;
    cancellingRef.current = true;
    setCancelling(true);
    let writeAttempted = false;
    try {
      const detail = await getBuyerErrandOrderDetail(demandId, {
        dataSource,
        connectBaseUrl,
      });
      if (
        detail.status !== "open" ||
        (detail.lifecycleRound ?? "1") !== lifecycleRound
      ) {
        setCancelDemandId(null);
        router.refresh();
        toast.error("需求状态已变化，正在刷新订单");
        return;
      }
      writeAttempted = true;
      await cancelErrandDemand(demandId, {
        dataSource,
        connectBaseUrl,
        updatedAt: detail.updatedAt ?? undefined,
        lifecycleRound,
      });
      toast.success("跑腿需求已撤回");
      setLockedCancelDemandId(demandId);
      setVerifiedCancelledDemandId(demandId);
      setCancelDemandId(null);
      router.refresh();
    } catch (error) {
      if (writeAttempted) {
        try {
          const latest = await getBuyerErrandOrderDetail(demandId, {
            dataSource,
            connectBaseUrl,
          });
          if (latest.status === "cancelled") {
            setLockedCancelDemandId(demandId);
            setVerifiedCancelledDemandId(demandId);
            toast.info("已读取最新撤回状态");
          } else if (latest.status === "open") {
            setLockedCancelDemandId(null);
            setVerifiedCancelledDemandId(null);
            toast.error(
              error instanceof Error
                ? `${error.message}，需求仍可撤回，请重新确认`
                : "撤回未完成，请重新确认",
            );
          } else {
            setLockedCancelDemandId(demandId);
            setVerifiedCancelledDemandId(null);
            toast.error("需求状态已变化，正在刷新订单");
          }
        } catch {
          setLockedCancelDemandId(demandId);
          setVerifiedCancelledDemandId(null);
          toast.error("无法确认撤回结果，请核实需求状态后再操作");
        }
        setCancelDemandId(null);
        router.refresh();
      } else {
        toast.error(
          error instanceof Error ? error.message : "需求状态读取失败，请重试",
        );
      }
    } finally {
      cancellingRef.current = false;
      setCancelling(false);
    }
  }

  async function verifyCancelDemand() {
    if (!lockedCancelDemandId || checkingCancelRef.current) return;
    checkingCancelRef.current = true;
    setCheckingCancel(true);
    try {
      const latest = await getBuyerErrandOrderDetail(lockedCancelDemandId, {
        dataSource,
        connectBaseUrl,
      });
      if (latest.status === "open") {
        setLockedCancelDemandId(null);
        setVerifiedCancelledDemandId(null);
        toast.info("需求仍可撤回，请重新确认");
      } else {
        setVerifiedCancelledDemandId(
          latest.status === "cancelled" ? lockedCancelDemandId : null,
        );
        toast.info("已读取最新需求状态，正在刷新订单");
        router.refresh();
      }
    } catch {
      toast.error("需求状态暂无法核实，请稍后重试");
    } finally {
      checkingCancelRef.current = false;
      setCheckingCancel(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="sr-only">订单</h1>

      <section className="flex flex-wrap items-center justify-between gap-4">
        <DisplayTabBar
          items={DESKTOP_ORDER_TABS}
          value={filters.type}
          onValueChange={(type) => update({ type })}
          ariaLabel="订单类型"
          variant="desktop"
        />
        <search className="w-full max-w-sm">
          <SearchInput
            value={filters.query}
            onChange={(event) => update({ q: event.target.value })}
            onClear={() => update({ q: "" })}
            onBlur={flushSearchRoute}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                event.nativeEvent.keyCode !== 229
              ) {
                flushSearchRoute();
              }
            }}
            placeholder="搜索订单号、商品或店铺"
            aria-label="搜索订单"
          />
        </search>
      </section>

      <DisplayTabPanel
        value={filters.type}
        items={DESKTOP_ORDER_TABS}
        className="gap-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            ariaLabel="订单查看身份"
            size="sm"
            value={filters.view}
            options={getViewOptions(filters.type)}
            onValueChange={(view) => update({ view })}
            className="min-w-[13rem]"
          />
          <p className="text-sm tabular-nums text-muted-foreground">
            {activeError
              ? "当前视角暂不可用"
              : `共 ${displayedOrders.length} 笔`}
          </p>
        </div>

        <ToggleGroup
          type="single"
          value={filters.status}
          variant="outline"
          size="sm"
          selectionVariant="primary"
          aria-label="订单状态"
          className="flex flex-wrap justify-start"
          onValueChange={(value) => {
            if (value) update({ status: value as OrderStatus });
          }}
        >
          {getStatusOptions(filters.type, filters.view).map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              className="h-8 min-w-0 rounded-full px-3 text-xs md:min-w-0"
            >
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {cancelLockActive &&
        filters.type === "errand" &&
        filters.view === "participant" ? (
          <Alert>
            <AlertTitle>
              {verifiedCancelledDemandId === lockedCancelDemandId
                ? "需求已撤回"
                : "撤回结果待核实"}
            </AlertTitle>
            <AlertDescription>
              {verifiedCancelledDemandId === lockedCancelDemandId
                ? "正在更新订单列表。"
                : "请核实需求状态，避免重复撤回。"}
            </AlertDescription>
            {verifiedCancelledDemandId !== lockedCancelDemandId ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                disabled={checkingCancel}
                onClick={() => void verifyCancelDemand()}
              >
                {checkingCancel ? "正在核实…" : "重新核实"}
              </Button>
            ) : null}
          </Alert>
        ) : null}

        {activeLoading ? (
          <OrderLoadingSkeletons
            label={isServerSearchActive ? "正在搜索订单" : "正在加载该视角订单"}
          />
        ) : activeError ? (
          <LoadFailure
            title={isServerSearchActive ? "订单搜索失败" : "该视角订单加载失败"}
            description="请稍后重新加载。"
            onRetry={() => {
              if (isServerSearchActive) void searchResource.refresh();
              else if (onRetry) onRetry();
              else router.refresh();
            }}
          />
        ) : displayedOrders.length === 0 &&
          !activeFeed.loadingMore &&
          !activeFeed.hasMore ? (
          <Empty
            icon={<RiFileList3Line className="size-5" />}
            title="没有符合条件的订单"
          />
        ) : displayedOrders.length > 0 ? (
          <section className="grid min-w-0 gap-3">
            {displayedOrders.map((order) => (
              <OrderItem
                key={order.id}
                order={
                  order.cancelDemandId === lockedCancelDemandId
                    ? { ...order, modifyHref: null }
                    : order
                }
                onCancelDemand={
                  order.cancelDemandId &&
                  order.cancelDemandId !== lockedCancelDemandId
                    ? () => {
                        cancelRound.current = order.lifecycleRound ?? "1";
                        setCancelDemandId(order.cancelDemandId!);
                      }
                    : undefined
                }
              />
            ))}
          </section>
        ) : null}

        {!activeError && !activeLoading ? (
          <InfiniteListStatus
            hasMore={activeFeed.hasMore}
            loading={activeFeed.loadingMore}
            error={activeFeed.loadMoreError}
            hasItems={displayedOrders.length > 0}
            showEndMessage={activeFeed.currentPage > 1}
            onLoadMore={() => void activeFeed.loadMore()}
            loadingFallback={<OrderLoadingSkeletons />}
          />
        ) : null}

        <Dialog
          open={cancelDemandId !== null}
          onOpenChange={(open) =>
            !cancellingRef.current && !open && setCancelDemandId(null)
          }
        >
          <DialogContent showCloseButton={!cancelling}>
            <DialogHeader>
              <DialogTitle>撤回跑腿需求？</DialogTitle>
              <DialogDescription>
                撤回后该需求将从跑腿大厅移除，团长将无法接单。此操作不可撤销。
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={cancelling}
                onClick={() => !cancellingRef.current && setCancelDemandId(null)}
              >
                保留需求
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={cancelling}
                onClick={() => void confirmCancelDemand()}
              >
                {cancelling ? <Spinner data-icon="inline-start" /> : null}
                {cancelling ? "正在撤回…" : "撤回需求"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DisplayTabPanel>
    </div>
  );
}

function OrderLoadingSkeletons({
  label = "正在加载更多订单",
}: {
  label?: string;
}) {
  return (
    <div className="grid min-w-0 gap-3" role="status" aria-label={label}>
      {Array.from({ length: 3 }, (_, index) => (
        <Item key={index} variant="outline" aria-hidden="true">
          <Skeleton className="size-14 shrink-0 rounded-lg" />
          <ItemContent className="gap-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-2/5" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-4 w-2/5" />
          </ItemContent>
        </Item>
      ))}
    </div>
  );
}

function getOrderKey(order: { id: string }) {
  return order.id;
}

function OrderItem({
  order,
  onCancelDemand,
}: {
  order: RenderableOrder;
  onCancelDemand?: () => void;
}) {
  const statusLabel = order.isExpired
    ? "已过期"
    : getStatusLabel(order.status, order.view);
  const statusVariant = order.isExpired
    ? "danger"
    : getStatusBadgeVariant(order.status);
  const content = (
    <Item
      variant="outline"
      className="min-w-0 rounded-2xl border-border/60 bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[border-color,box-shadow,background-color] hover:border-primary/35 hover:shadow-sm"
    >
      <OrderThumbnails order={order} />
      <ItemContent className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <ItemTitle className="min-w-0 truncate text-base">
            {order.title}
          </ItemTitle>
          <Badge variant={statusVariant} className="shrink-0">
            {statusLabel}
          </Badge>
        </div>
        {order.store ? (
          <ItemDescription className="truncate">{order.store}</ItemDescription>
        ) : null}
        <ItemDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {order.unitPriceCents !== null ? (
            <span className="tabular-nums">
              {formatPrice(order.unitPriceCents)}
              {order.quantity !== null ? ` × ${order.quantity}` : null}
            </span>
          ) : null}
          {order.itemCount > 1 ? <span>{order.itemCount} 种商品</span> : null}
          {formatOrderDate(order.createdAt) ? (
            <span>创建于 {formatOrderDate(order.createdAt)}</span>
          ) : null}
        </ItemDescription>
      </ItemContent>
      <div className="flex min-w-0 shrink-0 flex-col items-end gap-1.5 text-right sm:flex-row sm:items-center sm:gap-5">
        {order.summary &&
        (order.unitPriceCents === null || order.quantity === null) ? (
          <span className="max-w-44 truncate text-sm text-muted-foreground">
            {order.summary}
          </span>
        ) : null}
        <div className="flex min-w-0 flex-col items-end gap-1.5">
          {order.amount !== null ? (
            <span className="truncate text-lg font-bold tabular-nums text-primary">
              {formatPrice(order.amount)}
            </span>
          ) : null}
          {order.modifyHref || onCancelDemand ? (
            <div className="flex items-center gap-1.5">
              {order.modifyHref ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={order.modifyHref} prefetch={false}>
                    <RiEditLine data-icon="inline-start" aria-hidden="true" />
                    修改需求
                  </Link>
                </Button>
              ) : null}
              {onCancelDemand ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive-text"
                  onClick={onCancelDemand}
                >
                  撤回
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      {order.href && order.modifyHref ? (
        <ItemActions>
          <Button
            asChild
            size="icon-sm"
            variant="ghost"
            aria-label="查看订单详情"
          >
            <Link href={order.href} prefetch={false}>
              <RiArrowRightSLine className="size-5" />
            </Link>
          </Button>
        </ItemActions>
      ) : order.href ? (
        <ItemActions>
          <RiArrowRightSLine className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
        </ItemActions>
      ) : null}
    </Item>
  );

  if (!order.href) return <div className="opacity-60">{content}</div>;
  if (order.modifyHref) return <div className="block min-w-0">{content}</div>;

  return (
    <Link
      href={order.href}
      prefetch={false}
      className="group block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {content}
    </Link>
  );
}

function OrderThumbnails({ order }: { order: RenderableOrder }) {
  const imageUrls = order.imageUrls.slice(0, 3);

  if (imageUrls.length <= 1) {
    return (
      <ManagedImage
        src={imageUrls[0]}
        alt={order.title}
        fit="contain"
        className="size-14 shrink-0 rounded-lg"
      />
    );
  }

  return (
    <div className="flex shrink-0 -space-x-3" aria-label="商品图片">
      {imageUrls.map((src, index) => (
        <ManagedImage
          key={`${src}-${index}`}
          src={src}
          alt={`${order.title} 商品 ${index + 1}`}
          fit="contain"
          className="size-12 rounded-lg border-2 border-card"
        />
      ))}
    </div>
  );
}

function formatOrderDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : orderDateFormatter.format(date);
}

function mapSpotOrder(
  order: SpotOrder,
  view: "buyer" | "seller",
): RenderableOrder {
  const id = parsePositiveInt64RouteId(order.id);
  const returnTo = `/orders${view === "seller" ? "?view=seller" : ""}`;
  return {
    id: `${view}-${order.id}`,
    orderNo: order.orderNo || null,
    type: "spot",
    view,
    title: order.productTitle,
    store: order.store?.name ?? null,
    status: order.status,
    amount: order.totalAmountCents,
    summary: `现货 × ${order.quantity}`,
    imageUrls: order.productImageUrl ? [order.productImageUrl] : [],
    unitPriceCents: order.unitPriceCents,
    quantity: order.quantity,
    itemCount: 1,
    createdAt: order.createdAt,
    href: id
      ? `/orders/spot/${id}?view=${view}&returnTo=${encodeURIComponent(returnTo)}`
      : null,
    modifyHref: null,
    cancelDemandId: null,
    isExpired: false,
  };
}

function mapBuyerErrandOrder(order: BuyerErrandOrder): RenderableOrder {
  const id = parsePositiveInt64RouteId(order.id);
  const editStoreId = parsePositiveInt64RouteId(order.storeId);
  return {
    id: `participant-${order.id}`,
    orderNo: null,
    type: "errand",
    view: "participant",
    title:
      order.productTemplates
        .slice(0, 3)
        .map((template) => template.title)
        .join("、") ||
      order.store?.name ||
      "跑腿订单",
    store: order.store?.name ?? null,
    status: order.status,
    amount:
      (order.totalActualAmountCents ?? order.totalOriginAmountCents) +
      order.totalServiceFeeCents,
    summary: `${order.productTotalCount} 种商品 · 跑腿费 ${formatPrice(order.totalServiceFeeCents)}`,
    imageUrls: order.productTemplates
      .map((template) => template.mainImageUrl)
      .filter(Boolean),
    unitPriceCents: null,
    quantity: null,
    itemCount: order.productTotalCount,
    createdAt: order.createdAt,
    href: id ? `/orders/errand/${id}` : null,
    modifyHref:
      id && editStoreId && order.status === "open"
        ? `/group/shop/${editStoreId}?editDemandId=${id}`
        : null,
    cancelDemandId: id && order.status === "open" ? id : null,
    lifecycleRound: order.lifecycleRound,
    isExpired: false,
  };
}

function mapErrandTask(task: ErrandTaskBrief): RenderableOrder {
  const id = parsePositiveInt64RouteId(task.id);
  return {
    id: `captain-${task.id}`,
    orderNo: null,
    type: "errand",
    view: "captain",
    title: task.storeName,
    store: null,
    status: task.status,
    amount: null,
    summary: `${task.itemCount} 种商品`,
    imageUrls: task.items.map((item) => item.productImageUrl).filter(Boolean),
    unitPriceCents: null,
    quantity: null,
    itemCount: task.itemCount,
    createdAt: task.createdAt,
    href: id ? `/group/purchase/${id}` : null,
    modifyHref: null,
    cancelDemandId: null,
    isExpired: false,
  };
}

function filterOrders(
  orders: RenderableOrder[],
  filters: OrderFilters,
): RenderableOrder[] {
  const query = filters.query.trim().toLocaleLowerCase("zh-CN");
  return orders.filter(
    (order) =>
      order.type === filters.type &&
      order.view === filters.view &&
      matchesOrderStatus(filters.status, order.status) &&
      (!query ||
        order.title.toLocaleLowerCase("zh-CN").includes(query) ||
        order.store?.toLocaleLowerCase("zh-CN").includes(query) ||
        order.orderNo?.toLocaleLowerCase("zh-CN").includes(query)),
  );
}

function rememberView(
  remembered: RememberedOrderViews,
  filters: Pick<OrderFilters, "type" | "view">,
): RememberedOrderViews {
  if (
    filters.type === "spot" &&
    (filters.view === "buyer" || filters.view === "seller")
  ) {
    return { ...remembered, spot: filters.view };
  }
  if (
    filters.type === "errand" &&
    (filters.view === "participant" || filters.view === "captain")
  ) {
    return { ...remembered, errand: filters.view };
  }
  return remembered;
}

function getCurrentError(
  filters: OrderFilters,
  errors: OrdersViewProps["errors"],
): boolean {
  if (filters.type === "spot" && filters.view === "seller")
    return errors.spotSeller;
  if (filters.type === "errand" && filters.view === "participant") {
    return errors.errandParticipant;
  }
  if (filters.type === "errand" && filters.view === "captain") {
    return errors.errandCaptain;
  }
  return errors.spotBuyer;
}
