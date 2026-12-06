"use client";

import {
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type TouchEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { BrandIllustration } from "./brand-illustration";
import {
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
import Link from "@/components/mobile-link";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { RiStore2Line } from "@remixicon/react";
import {
  Card,
  CardContent,
  CardHeader,
} from "@workspace/ui/components/card";
import { Empty } from "@workspace/ui/components/empty";
import { ExpandableSearch } from "@workspace/ui/components/expandable-search";
import { InfiniteListStatus } from "@/components/infinite-list-status";
import { LoadFailure } from "@/components/load-failure";
import { useMobileScrollAtTop } from "@/components/mobile-scroll-context";
import { cn } from "@workspace/ui/lib/utils";
import {
  DisplayTabBar,
  DisplayTabPanel,
  type DisplayTabOption,
} from "@workspace/ui/components/display-tabs";
import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@workspace/ui/components/segmented-control";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group";
import { Spinner } from "@workspace/ui/components/spinner";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { toast } from "sonner";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { useInfinitePage } from "@workspace/ui/hooks/use-infinite-page";
import { useSearchHistory } from "@workspace/ui/hooks/use-search-history";

import { getBuyerErrandOrderAmountCents } from "@/lib/buyer-errand-order-detail";
import { buildBuyerErrandOrderDetailHref } from "@/lib/buyer-errand-order-route";
import {
  DEFAULT_REMEMBERED_ORDER_VIEWS,
  getOrderFiltersFromParams,
  getStatusBadgeVariant,
  getStatusLabel,
  getStatusOptions,
  getViewOptions,
  matchesOrderStatus,
  updateOrderFilterParams,
  type OrderFilters,
  type OrderStatus,
  type OrderType,
  type OrderView,
  type RememberedOrderViews,
  type RenderableOrderStatus,
} from "@/lib/order-filters";
import { buildSpotOrderDetailHref } from "@/lib/spot-order-route";
import { resolveTabSwipe } from "@/lib/tab-swipe";
import { ManagedImage } from "./managed-image";
import { PocketList } from "./pocket/pocket-list";
import { PocketProvider } from "./pocket/shared";

type MobileOrderTab = OrderType | "pocket";

const MOBILE_ORDER_TABS: readonly DisplayTabOption<MobileOrderTab>[] = [
  { value: "spot", label: "现货" },
  { value: "errand", label: "跑腿" },
  { value: "pocket", label: "Pocket" },
];

const POCKET_PERSPECTIVE_OPTIONS: readonly SegmentedControlOption<
  "owner" | "member"
>[] = [
  { value: "owner", label: "我发起的" },
  { value: "member", label: "我参与的" },
];

const SWIPE_IGNORED_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [data-no-tab-swipe="true"]';

function isHorizontallyScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement,
): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== boundary) {
    if (
      node instanceof HTMLElement &&
      node.scrollWidth > node.clientWidth + 1
    ) {
      const overflowX = window.getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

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
};

const orderDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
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
  initialPocketTab?: boolean;
  initialPocketPerspective?: "owner" | "member";
  refreshKey?: string;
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
  initialPocketTab = false,
  initialPocketPerspective = "owner",
  refreshKey,
  onRetry,
}: OrdersViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [filters, setFilters] = useState<OrderFilters>(initialFilters);
  const [pocketTab, setPocketTab] = useState(initialPocketTab);
  const [pocketPerspective, setPocketPerspective] = useState(
    initialPocketPerspective,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const { history, addHistory, removeHistory, clearHistory } = useSearchHistory(
    "sast-shop:search-history:orders",
  );
  const isAtTop = useMobileScrollAtTop();
  const pocketOptions = useMemo(
    () => ({ dataSource, connectBaseUrl }),
    [dataSource, connectBaseUrl],
  );
  const [rememberedViews, setRememberedViews] = useState<RememberedOrderViews>(
    () =>
      rememberOrderView(
        DEFAULT_REMEMBERED_ORDER_VIEWS,
        initialFilters.type,
        initialFilters.view,
      ),
  );
  const statusScrollRef = useRef<HTMLDivElement | null>(null);
  const searchRouteTimerRef = useRef<number | null>(null);
  const pendingSearchHrefRef = useRef<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const activeTab: MobileOrderTab = pocketTab ? "pocket" : filters.type;
  const searchExpanded = !pocketTab && (searchOpen || filters.query.length > 0);
  const searchOverlayActive =
    searchExpanded && filters.query.trim().length === 0;
  const [statusScrollState, setStatusScrollState] = useState({
    canScrollLeft: false,
    canScrollRight: false,
  });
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
  const statusOptions = getStatusOptions(filters.type, filters.view);
  const viewOptions = getViewOptions(filters.type);
  const orders = useMemo<RenderableOrder[]>(
    () => [
      ...spotBuyerFeed.items.map((order) => mapSpotOrder(order, "buyer")),
      ...spotSellerFeed.items.map((order) => mapSpotOrder(order, "seller")),
      ...buyerErrandFeed.items.map(mapBuyerErrandOrder),
      ...errandTaskFeed.items.map(mapErrandTaskBrief),
    ],
    [
      buyerErrandFeed.items,
      errandTaskFeed.items,
      spotBuyerFeed.items,
      spotSellerFeed.items,
    ],
  );
  const filteredOrders = useMemo(
    () => filterOrders(orders, filters),
    [filters, orders],
  );
  const currentError = getCurrentError(filters, errors);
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
    !pocketTab &&
    normalizedSearchQuery &&
    effectiveSearchQuery === normalizedSearchQuery,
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
          items: result.items.map(mapErrandTaskBrief),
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
    "mobile:orders:search",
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
    refreshKey,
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
  const displayedOrders = isServerSearchActive
    ? searchFeed.items
    : filteredOrders;
  const activeFeed = isServerSearchActive ? searchFeed : currentFeed;
  const activeError = isServerSearchActive
    ? Boolean(searchResource.error && !searchResource.data)
    : currentError;
  const activeLoading = isServerSearchActive
    ? !searchResource.data && !searchResource.error
    : currentLoading;
  const {
    hasMore: currentFeedHasMore,
    loadingMore: currentFeedLoadingMore,
    loadMoreError: currentFeedLoadMoreError,
    loadMore: loadMoreCurrentFeed,
  } = currentFeed;
  const updateStatusScrollState = useCallback(() => {
    const element = statusScrollRef.current;
    if (!element) return;
    setStatusScrollState({
      canScrollLeft: element.scrollLeft > 1,
      canScrollRight:
        element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
    });
  }, []);

  const initialPropsKey = JSON.stringify([
    initialFilters.type,
    initialFilters.view,
    initialFilters.status,
    initialFilters.query,
    initialPocketTab,
    initialPocketPerspective,
  ]);
  const prevInitialPropsKeyRef = useRef(initialPropsKey);
  const lastLocalPropsKeyRef = useRef<string | null>(null);
  const autoLoadCountRef = useRef<{ key: string; count: number }>({
    key: "",
    count: 0,
  });

  useEffect(() => {
    if (prevInitialPropsKeyRef.current === initialPropsKey) return;
    prevInitialPropsKeyRef.current = initialPropsKey;
    if (lastLocalPropsKeyRef.current === initialPropsKey) {
      lastLocalPropsKeyRef.current = null;
      return;
    }
    if (searchRouteTimerRef.current !== null) {
      window.clearTimeout(searchRouteTimerRef.current);
      searchRouteTimerRef.current = null;
    }
    pendingSearchHrefRef.current = null;
    setPocketTab(initialPocketTab);
    setPocketPerspective(initialPocketPerspective);
    setFilters(initialFilters);
    setRememberedViews((current) =>
      rememberOrderView(current, initialFilters.type, initialFilters.view),
    );
  }, [
    initialFilters,
    initialPocketPerspective,
    initialPocketTab,
    initialPropsKey,
  ]);

  useEffect(() => {
    const syncFiltersFromLocation = () => {
      if (searchRouteTimerRef.current !== null) {
        window.clearTimeout(searchRouteTimerRef.current);
        searchRouteTimerRef.current = null;
      }
      pendingSearchHrefRef.current = null;
      const nextFilters = getOrderFiltersFromParams(
        new URLSearchParams(window.location.search),
      );

      setPocketTab(
        new URLSearchParams(window.location.search).get("tab") === "pocket",
      );
      setPocketPerspective(
        new URLSearchParams(window.location.search).get("pocketView") ===
          "member"
          ? "member"
          : "owner",
      );
      setFilters(nextFilters);
      setRememberedViews((current) =>
        rememberOrderView(current, nextFilters.type, nextFilters.view),
      );
    };

    syncFiltersFromLocation();
    window.addEventListener("popstate", syncFiltersFromLocation);

    return () => {
      if (searchRouteTimerRef.current !== null) {
        window.clearTimeout(searchRouteTimerRef.current);
      }
      pendingSearchHrefRef.current = null;
      window.removeEventListener("popstate", syncFiltersFromLocation);
    };
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(updateStatusScrollState);
    const scroller = statusScrollRef.current;
    if (!scroller || typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(frame);
    }
    const observer = new ResizeObserver(updateStatusScrollState);
    observer.observe(scroller);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [filters.type, filters.view, pocketTab, updateStatusScrollState]);

  useEffect(() => {
    const trimmedQuery = filters.query.trim();
    const shouldFillEmptyFilter = filteredOrders.length === 0;
    const autoLoadKey = `${filters.type}:${filters.view}:${filters.status}:${trimmedQuery}`;

    if (autoLoadCountRef.current.key !== autoLoadKey) {
      autoLoadCountRef.current = { key: autoLoadKey, count: 0 };
    }

    if (
      pocketTab ||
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
    filteredOrders.length,
    filters.query,
    filters.status,
    filters.type,
    filters.view,
    loadMoreCurrentFeed,
    pocketTab,
  ]);

  function updateFilters(updates: {
    type?: OrderType;
    view?: OrderView;
    status?: OrderStatus;
    q?: string;
  }) {
    const nextRememberedViews = updates.view
      ? rememberOrderView(rememberedViews, filters.type, updates.view)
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
    const nextParams = updateOrderFilterParams(currentParams, {
      ...updates,
      rememberedViews: nextRememberedViews,
    });
    if (updates.type !== undefined) {
      nextParams.delete("tab");
      setPocketTab(false);
      setSearchOpen(false);
    }
    const nextFilters = getOrderFiltersFromParams(nextParams);

    setFilters(nextFilters);
    if (nextRememberedViews !== rememberedViews) {
      setRememberedViews(nextRememberedViews);
    }

    const nextHref = nextParams.toString()
      ? `${pathname}?${nextParams.toString()}`
      : pathname;
    const onlySearchChanged =
      updates.q !== undefined &&
      updates.type === undefined &&
      updates.view === undefined &&
      updates.status === undefined;

    if (searchRouteTimerRef.current !== null) {
      window.clearTimeout(searchRouteTimerRef.current);
      searchRouteTimerRef.current = null;
    }

    if (onlySearchChanged) {
      pendingSearchHrefRef.current = nextHref;
      searchRouteTimerRef.current = window.setTimeout(() => {
        flushPendingSearchRoute();
      }, 250);
    } else {
      pendingSearchHrefRef.current = null;
      const nextPocketTab = updates.type !== undefined ? false : pocketTab;
      lastLocalPropsKeyRef.current = JSON.stringify([
        nextFilters.type,
        nextFilters.view,
        nextFilters.status,
        nextFilters.query,
        nextPocketTab,
        pocketPerspective,
      ]);
      if (pathname !== "/") {
        window.history.replaceState(window.history.state, "", nextHref);
      }
    }
  }

  function flushPendingSearchRoute() {
    if (searchRouteTimerRef.current !== null) {
      window.clearTimeout(searchRouteTimerRef.current);
      searchRouteTimerRef.current = null;
    }

    const pendingHref = pendingSearchHrefRef.current;
    pendingSearchHrefRef.current = null;
    if (pendingHref) {
      const searchString = pendingHref.includes("?")
        ? pendingHref.slice(pendingHref.indexOf("?") + 1)
        : "";
      const parsed = new URLSearchParams(searchString);
      const parsedFilters = getOrderFiltersFromParams(parsed);
      lastLocalPropsKeyRef.current = JSON.stringify([
        parsedFilters.type,
        parsedFilters.view,
        parsedFilters.status,
        parsedFilters.query,
        parsed.get("tab") === "pocket",
        parsed.get("pocketView") === "member" ? "member" : "owner",
      ]);
      if (pathname !== "/") {
        window.history.replaceState(window.history.state, "", pendingHref);
      }
    }
  }

  function cancelPendingSearchRoute() {
    if (searchRouteTimerRef.current !== null) {
      window.clearTimeout(searchRouteTimerRef.current);
      searchRouteTimerRef.current = null;
    }
    pendingSearchHrefRef.current = null;
  }

  function openPocketTab() {
    flushPendingSearchRoute();
    const params = new URLSearchParams(window.location.search);
    params.set("tab", "pocket");
    const parsedFilters = getOrderFiltersFromParams(params);
    lastLocalPropsKeyRef.current = JSON.stringify([
      parsedFilters.type,
      parsedFilters.view,
      parsedFilters.status,
      parsedFilters.query,
      true,
      params.get("pocketView") === "member" ? "member" : "owner",
    ]);
    if (pathname !== "/") {
      window.history.replaceState(
        window.history.state,
        "",
        `${pathname}?${params}`,
      );
    }
    setSearchOpen(false);
    setPocketTab(true);
  }

  function updatePocketPerspective(value: string) {
    const next = value === "member" ? "member" : "owner";
    const params = new URLSearchParams(window.location.search);
    if (next === "member") params.set("pocketView", next);
    else params.delete("pocketView");
    const parsedFilters = getOrderFiltersFromParams(params);
    lastLocalPropsKeyRef.current = JSON.stringify([
      parsedFilters.type,
      parsedFilters.view,
      parsedFilters.status,
      parsedFilters.query,
      params.get("tab") === "pocket",
      next,
    ]);
    if (pathname !== "/") {
      window.history.replaceState(
        window.history.state,
        "",
        `${pathname}?${params}`,
      );
    }
    setPocketPerspective(next);
  }

  function selectOrderTab(nextTab: MobileOrderTab) {
    if (nextTab === "pocket") {
      openPocketTab();
    } else {
      updateFilters({ type: nextTab });
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = event.target;
    if (
      !(target instanceof Node) ||
      !event.currentTarget.contains(target) ||
      (target instanceof Element && target.closest(SWIPE_IGNORED_SELECTOR)) ||
      isHorizontallyScrollableAncestor(target, event.currentTarget)
    ) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0]!;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0]!;
    const direction = resolveTabSwipe(start, {
      x: touch.clientX,
      y: touch.clientY,
    });
    if (!direction) return;

    const currentIndex = MOBILE_ORDER_TABS.findIndex(
      (item) => item.value === activeTab,
    );
    const nextIndex =
      direction === "next" ? currentIndex + 1 : currentIndex - 1;
    const nextTab = MOBILE_ORDER_TABS[nextIndex];
    if (nextTab) {
      selectOrderTab(nextTab.value);
    }
  }

  function handleTouchCancel() {
    touchStartRef.current = null;
  }

  return (
    <div
      className="flex min-w-0 flex-1 flex-col gap-3 pt-1 pb-6"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      <h1 className="sr-only">订单</h1>

      <header
        data-translucent={searchOverlayActive ? undefined : "background"}
        data-scrolled={isAtTop ? "false" : "true"}
        className={cn(
          "sticky top-0 -mx-4 px-4 pt-3 pb-2 transition-[border-color,box-shadow] md:-mx-6 md:px-6",
          searchExpanded ? "z-40" : "z-20",
          searchOverlayActive
            ? "pointer-events-none border-transparent bg-transparent shadow-none"
            : cn(
                "bg-background/92 backdrop-blur-md",
                !isAtTop &&
                  "border-b border-border/60 shadow-[0_2px_8px_rgba(0,0,0,0.04)]",
              ),
        )}
      >
        <div className="relative flex h-11 w-full items-center justify-between gap-2">
          <div
            aria-hidden={searchExpanded || undefined}
            className={cn(
              "min-w-0 flex-1 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              !pocketTab && "pr-13",
              searchExpanded &&
                "pointer-events-none -translate-x-2 scale-[0.96] opacity-0",
            )}
          >
            <DisplayTabBar
              items={MOBILE_ORDER_TABS}
              value={activeTab}
              onValueChange={selectOrderTab}
              ariaLabel="订单类型"
              variant="mobile"
            />
          </div>
          {!pocketTab ? (
            <ExpandableSearch
              value={filters.query}
              onChange={(event) => updateFilters({ q: event.target.value })}
              onClear={() => updateFilters({ q: "" })}
              open={searchOpen}
              onOpenChange={setSearchOpen}
              history={history}
              onSelectHistory={(term) => updateFilters({ q: term })}
              onRemoveHistory={removeHistory}
              onClearHistory={clearHistory}
              onCommitSearch={addHistory}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  event.nativeEvent.keyCode !== 229
                ) {
                  flushPendingSearchRoute();
                }
              }}
              triggerLabel="搜索店铺或商品"
              aria-label="搜索店铺或商品"
              placeholder="搜索店铺或商品"
            />
          ) : null}
        </div>
      </header>

      <DisplayTabPanel
        value={activeTab}
        items={MOBILE_ORDER_TABS}
        className="gap-3"
      >
        <SegmentedControl<string>
          fullWidth
          ariaLabel={pocketTab ? "Pocket视角" : "订单视角"}
          options={pocketTab ? POCKET_PERSPECTIVE_OPTIONS : viewOptions}
          value={pocketTab ? pocketPerspective : filters.view}
          onValueChange={(value) => {
            if (pocketTab) updatePocketPerspective(value);
            else updateFilters({ view: value as OrderView });
          }}
        />

        {!pocketTab ? (
          <div
            data-no-tab-swipe="true"
            className="flex min-w-0 items-center gap-2 pb-1"
          >
            <Button
              type="button"
              variant={filters.status === "all" ? "default" : "outline"}
              size="sm"
              className={cn(
                "relative h-9 shrink-0 rounded-full px-3 text-xs after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']",
                filters.status !== "all" &&
                  "border-border/70 bg-card text-muted-foreground",
              )}
              aria-pressed={filters.status === "all"}
              onClick={() => updateFilters({ status: "all" })}
            >
              全部
            </Button>
            <div className="relative min-w-0 flex-1 overflow-x-clip">
              {statusScrollState.canScrollLeft ? (
                <span className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-background to-transparent" />
              ) : null}
              <div
                ref={statusScrollRef}
                className="min-w-0 touch-pan-x overflow-x-auto overscroll-x-contain py-1 -my-1 app-scrollbar"
                onScroll={updateStatusScrollState}
              >
                <ToggleGroup
                  type="single"
                  value={filters.status === "all" ? "" : filters.status}
                  variant="outline"
                  size="sm"
                  spacing={1}
                  selectionVariant="primary"
                  aria-label="订单状态筛选"
                  className="w-max flex-nowrap"
                  onValueChange={(value) => {
                    if (value) updateFilters({ status: value as OrderStatus });
                  }}
                >
                  {statusOptions.slice(1).map((option) => (
                    <ToggleGroupItem
                      key={option.value}
                      value={option.value}
                      aria-label={`筛选${option.label}订单`}
                      className="relative h-9 min-w-0 rounded-full px-3 text-xs data-[state=off]:border-border/70 data-[state=off]:bg-card data-[state=off]:text-muted-foreground after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']"
                    >
                      {option.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              {statusScrollState.canScrollRight ? (
                <span className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-background to-transparent" />
              ) : null}
            </div>
          </div>
        ) : null}

        {pocketTab ? (
          <PocketProvider options={pocketOptions}>
            <PocketList refreshKey={refreshKey} perspective={pocketPerspective} />
          </PocketProvider>
        ) : (
          <div
            className="flex min-w-0 flex-1 flex-col"
            onClickCapture={(event) => {
              if (
                event.target instanceof Element &&
                event.target.closest("a[href]")
              ) {
                cancelPendingSearchRoute();
                const trimmedQuery = filters.query.trim();
                if (trimmedQuery) {
                  addHistory(trimmedQuery);
                }
              }
            }}
          >
            {activeLoading ? (
              <OrderLoadingSkeletons
                label={
                  isServerSearchActive ? "正在搜索订单" : "正在加载该视角订单"
                }
              />
            ) : (
              <OrderList
                filters={filters}
                orders={displayedOrders}
                hasError={activeError}
                showEmpty={!activeFeed.loadingMore && !activeFeed.hasMore}
                onRetry={() => {
                  if (isServerSearchActive) void searchResource.refresh();
                  else if (onRetry) onRetry();
                  else router.refresh();
                }}
              />
            )}
            {!activeError && !activeLoading ? (
              <InfiniteListStatus
                hasMore={activeFeed.hasMore}
                loading={activeFeed.loadingMore}
                error={activeFeed.loadMoreError}
                hasItems={displayedOrders.length > 0}
                showEndMessage={activeFeed.currentPage > 1}
                onLoadMore={() => void activeFeed.loadMore()}
                loadingFallback={<OrderLoadingSkeletons />}
                endMessageClassName="pt-6"
              />
            ) : null}
          </div>
        )}
      </DisplayTabPanel>
    </div>
  );
}

function OrderList({
  filters,
  orders,
  hasError,
  showEmpty,
  onRetry,
}: {
  filters: OrderFilters;
  orders: RenderableOrder[];
  hasError: boolean;
  showEmpty: boolean;
  onRetry: () => void;
}) {
  if (hasError) {
    return (
      <LoadFailure
        variant="page"
        title="订单加载失败"
        description="网络或服务暂时不可用，请稍后重试。"
        onRetry={onRetry}
      />
    );
  }

  if (orders.length === 0 && showEmpty) {
    return (
      <Empty
        className="flex-1"
        illustration={
          <BrandIllustration
            name={filters.query.trim() ? "search-empty" : "orders"}
            size={112}
          />
        }
        title={filters.query.trim() ? "没有匹配的订单" : getEmptyTitle(filters)}
      />
    );
  }

  if (orders.length === 0) return null;

  return (
    <section
      aria-label="订单列表"
      className="grid min-w-0 gap-3 md:grid-cols-2"
    >
      {orders.map((order) => (
        <OrderCard key={order.id} order={order} />
      ))}
    </section>
  );
}

function OrderLoadingSkeletons({
  label = "正在加载更多订单",
}: {
  label?: string;
}) {
  return (
    <div
      className="grid min-w-0 gap-3 md:grid-cols-2"
      role="status"
      aria-label={label}
    >
      {Array.from({ length: 2 }, (_, index) => (
        <Card key={index} aria-hidden="true">
          <CardHeader className="gap-2 pb-3">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-3/5" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-4 w-2/5" />
          </CardHeader>
          <CardContent className="flex items-center gap-3 pb-3">
            <Skeleton className="size-16 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </CardContent>
          <div className="flex justify-between border-t bg-muted/30 px-4 py-3">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-5 w-20" />
          </div>
        </Card>
      ))}
    </div>
  );
}

function getOrderKey(order: { id: string }) {
  return order.id;
}

function OrderCard({ order }: { order: RenderableOrder }) {
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    if (!navigating) return;

    const timeout = window.setTimeout(() => {
      setNavigating(false);
      toast.error("订单详情打开失败，请重试");
    }, 10_000);

    return () => window.clearTimeout(timeout);
  }, [navigating]);

  function handleNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    if (navigating) {
      event.preventDefault();
      return;
    }

    setNavigating(true);
  }

  const createdAt = formatOrderDate(order.createdAt);
  const headerLabel =
    order.store || (order.view === "captain" ? "团长采购" : null);
  const showPriceLine = order.unitPriceCents !== null;
  const showSummaryLine =
    Boolean(order.summary) &&
    !(order.unitPriceCents !== null && order.quantity !== null);

  const card = (
    <Card
      aria-busy={navigating}
      className="relative min-w-0 overflow-hidden rounded-2xl border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors group-hover:border-primary/40 group-active:border-primary/40 group-active:bg-accent/25"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
        {headerLabel ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <RiStore2Line className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{headerLabel}</span>
          </span>
        ) : (
          <span />
        )}
        <Badge
          variant={getStatusBadgeVariant(order.status)}
          className="shrink-0"
        >
          {getStatusLabel(order.status, order.view)}
        </Badge>
      </div>
      <div className="flex min-w-0 items-center gap-3 px-4 pb-3">
        <OrderThumbnails order={order} />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
            {order.title}
          </h3>
          {showPriceLine ? (
            <p className="text-sm font-medium tabular-nums text-foreground/85">
              {formatPrice(order.unitPriceCents!)}
              {order.quantity !== null ? ` × ${order.quantity}` : null}
            </p>
          ) : showSummaryLine ? (
            <p className="truncate text-sm text-muted-foreground">
              {order.summary}
            </p>
          ) : null}
        </div>
      </div>
      {createdAt || order.amount !== null ? (
        <div className="mx-4 flex min-w-0 items-center justify-between gap-3 border-t border-border/50 py-2.5">
          {createdAt ? (
            <span className="text-xs tabular-nums text-muted-foreground">
              创建于 {createdAt}
            </span>
          ) : null}
          {order.amount !== null ? (
            <div className="ml-auto flex shrink-0 items-baseline gap-1 text-right">
              <span className="text-xs text-muted-foreground">合计</span>
              <span className="text-[17px] font-bold tabular-nums text-primary">
                {formatPrice(order.amount)}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
      {navigating ? (
        <span className="absolute inset-0 flex items-center justify-center bg-card/80 motion-safe:animate-overlay-in">
          <Spinner className="size-5" />
          <span className="sr-only">正在打开订单详情</span>
        </span>
      ) : null}
    </Card>
  );

  if (!order.href) return card;

  return (
    <Link
      href={order.href}
      aria-disabled={navigating}
      onClick={handleNavigation}
      className="group min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {card}
    </Link>
  );
}

function OrderThumbnails({ order }: { order: RenderableOrder }) {
  const imageUrls = order.imageUrls.slice(0, 3);

  if (imageUrls.length <= 1) {
    return (
      <ManagedImage
        fit="contain"
        src={imageUrls[0]}
        alt={order.title}
        className="size-16 shrink-0 rounded-xl"
      />
    );
  }

  return (
    <div className="flex shrink-0 -space-x-3" aria-label="商品图片">
      {imageUrls.map((src, index) => (
        <ManagedImage
          fit="contain"
          key={`${src}-${index}`}
          src={src}
          alt={`${order.title} 商品 ${index + 1}`}
          className="size-14 rounded-xl border-2 border-card"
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

function getEmptyTitle(filters: OrderFilters): string {
  if (filters.type === "spot" && filters.view === "seller") {
    return "暂无现货卖方订单";
  }

  if (filters.type === "errand" && filters.view === "participant") {
    return "暂无跑腿拼单订单";
  }

  if (filters.type === "errand" && filters.view === "captain") {
    return "暂无团长任务";
  }

  return "暂无现货买方订单";
}

function getCurrentError(
  filters: OrderFilters,
  errors: OrdersViewProps["errors"],
): boolean {
  if (filters.type === "spot" && filters.view === "seller") {
    return errors.spotSeller;
  }

  if (filters.type === "errand" && filters.view === "participant") {
    return errors.errandParticipant;
  }

  if (filters.type === "errand" && filters.view === "captain") {
    return errors.errandCaptain;
  }

  return errors.spotBuyer;
}

function mapSpotOrder(
  order: SpotOrder,
  view: "buyer" | "seller",
): RenderableOrder {
  return {
    id: `${view}-${order.id}`,
    orderNo: order.orderNo || null,
    type: "spot",
    view,
    title: order.productTitle,
    store: order.store?.name ?? null,
    status: order.status,
    amount: order.totalAmountCents,
    summary: `${order.quantity} 件商品`,
    imageUrls: order.productImageUrl ? [order.productImageUrl] : [],
    unitPriceCents: order.unitPriceCents,
    quantity: order.quantity,
    itemCount: 1,
    createdAt: order.createdAt,
    href: buildSpotOrderDetailHref(order.id, view),
  };
}

function mapBuyerErrandOrder(order: BuyerErrandOrder): RenderableOrder {
  const amount = getBuyerErrandOrderAmountCents({ ...order, bill: null });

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
    amount,
    summary: `${order.productTotalCount} 种商品`,
    imageUrls: order.productTemplates
      .map((template) => template.mainImageUrl)
      .filter(Boolean),
    unitPriceCents: null,
    quantity: null,
    itemCount: order.productTotalCount,
    createdAt: order.createdAt,
    href: buildBuyerErrandOrderDetailHref(order.id),
  };
}

function mapErrandTaskBrief(task: ErrandTaskBrief): RenderableOrder {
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
    href: `/group/purchase/${task.id}`,
  };
}

function filterOrders(
  orders: RenderableOrder[],
  filters: OrderFilters,
): RenderableOrder[] {
  const query = filters.query.trim().toLowerCase();

  return orders.filter(
    (order) =>
      order.type === filters.type &&
      order.view === filters.view &&
      matchesRenderableStatus(filters, order.status) &&
      (!query ||
        order.store?.toLowerCase().includes(query) ||
        order.title.toLowerCase().includes(query)),
  );
}

function matchesRenderableStatus(
  filters: OrderFilters,
  status: RenderableOrderStatus,
): boolean {
  return matchesOrderStatus(filters.status, status);
}

function rememberOrderView(
  rememberedViews: RememberedOrderViews,
  type: OrderType,
  view: OrderView,
): RememberedOrderViews {
  if (type === "spot" && (view === "buyer" || view === "seller")) {
    return { ...rememberedViews, spot: view };
  }

  if (type === "errand" && (view === "participant" || view === "captain")) {
    return { ...rememberedViews, errand: view };
  }

  return rememberedViews;
}
