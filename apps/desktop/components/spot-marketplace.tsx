"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RiEditLine, RiShoppingBag3Line, RiStore2Line } from "@remixicon/react";
import {
  createSpotOrders,
  getSpotGoods,
  getStore,
  listSpotGoods,
  type DataSource,
  type ListSpotGoodsResult,
  type ServiceOptions,
  type SpotGoods,
  type SpotGoodsBrief,
} from "@sast-shop/api";
import { formatPrice, hasMoreSpotGoods } from "@sast-shop/domain";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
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
import { Spinner } from "@workspace/ui/components/spinner";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { QuantityStepper } from "@workspace/ui/components/quantity-stepper";
import { toast } from "sonner";
import { useInfinitePage } from "@workspace/ui/hooks/use-infinite-page";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";

import {
  clampPurchaseQuantity,
  mapSpotProductBriefs,
  mapSpotProductDetail,
  type SpotProduct,
  type SpotProductBrief,
} from "@/lib/spot-marketplace";
import { ManagedImage } from "./managed-image";
import { SpotGoodsEditor } from "./spot-goods-editor";
import { useTransactionAgreement } from "./transaction-agreement-provider";

export function SpotMarketplace({
  dataSource,
  connectBaseUrl,
  initialPage,
  currentUserId = null,
  query: controlledQuery,
  onQueryChange,
  error,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  initialPage: ListSpotGoodsResult;
  currentUserId?: string | null;
  query?: string;
  onQueryChange?: (next: string) => void;
  error: string | null;
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const serviceOptions: ServiceOptions = useMemo(
    () => ({ dataSource, connectBaseUrl }),
    [connectBaseUrl, dataSource],
  );
  const [uncontrolledQuery, setUncontrolledQuery] = useState("");
  const isControlledSearch = controlledQuery !== undefined;
  const query = isControlledSearch ? controlledQuery : uncontrolledQuery;
  const setQuery = onQueryChange ?? setUncontrolledQuery;
  const keyword = query.trim();
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedKeyword(keyword), 250);
    return () => window.clearTimeout(timeout);
  }, [keyword]);
  const search = useCachedResource({
    cacheKey: JSON.stringify([
      "desktop:spot-search",
      dataSource,
      connectBaseUrl,
      initialPage.pageSize,
      debouncedKeyword,
    ]),
    staleTime: 30_000,
    refreshKey: initialPage,
    load: () =>
      debouncedKeyword
        ? listSpotGoods({
            dataSource,
            connectBaseUrl,
            page: 1,
            pageSize: initialPage.pageSize,
            keyword: debouncedKeyword,
          })
        : Promise.resolve(initialPage),
  });
  const searching =
    keyword !== debouncedKeyword || Boolean(keyword && !search.data);
  const searchError =
    keyword === debouncedKeyword && keyword && search.error
      ? "搜索暂不可用，请稍后重试"
      : null;
  const resultPage = keyword ? search.data : initialPage;
  const firstPage = useMemo(
    () =>
      !searching && resultPage
        ? {
            items: resultPage.goods,
            currentPage: resultPage.currentPage,
            pageSize: resultPage.pageSize,
            totalCount: resultPage.totalCount,
            hasMore: hasMoreSpotGoods(resultPage),
          }
        : {
            items: [],
            currentPage: 1,
            pageSize: initialPage.pageSize,
            totalCount: 0,
            hasMore: false,
          },
    [initialPage.pageSize, resultPage, searching],
  );
  const loadPage = useCallback(
    async (page: number) => {
      const result = await listSpotGoods({
        dataSource,
        connectBaseUrl,
        page,
        pageSize: initialPage.pageSize,
        keyword: debouncedKeyword,
      });
      return {
        items: result.goods,
        currentPage: result.currentPage,
        pageSize: result.pageSize,
        totalCount: result.totalCount,
        hasMore: hasMoreSpotGoods(result),
      };
    },
    [connectBaseUrl, dataSource, initialPage.pageSize, debouncedKeyword],
  );
  const {
    items: loadedGoods,
    setItems: setLoadedGoods,
    currentPage,
    loadingMore,
    loadMoreError,
    hasMore,
    totalCount,
    loadMore,
  } = useInfinitePage({
    initialPage: firstPage,
    loadPage,
    getKey: getSpotGoodsKey,
    identity: JSON.stringify([dataSource, connectBaseUrl, keyword]),
  });

  const products = useMemo(
    () => mapSpotProductBriefs(loadedGoods),
    [loadedGoods],
  );
  const [selectedBrief, setSelectedBrief] = useState<SpotProductBrief | null>(
    null,
  );
  const [selected, setSelected] = useState<SpotProduct | null>(null);
  const [rawDetail, setRawDetail] = useState<SpotGoods | null>(null);
  const [detailStatus, setDetailStatus] = useState<
    "idle" | "loading" | "error"
  >("idle");
  const [editingOwnGoods, setEditingOwnGoods] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [selfPurchaseOrderId, setSelfPurchaseOrderId] = useState<string | null>(
    null,
  );
  const [unverifiedOrderVersion, setUnverifiedOrderVersion] = useState<
    string | null
  >(null);
  const submittingRef = useRef(false);
  const detailRequestRef = useRef(0);
  const isOwnGoods = Boolean(
    currentUserId && selected && selected.sellerId === currentUserId,
  );

  function closeDialogForce() {
    detailRequestRef.current += 1;
    setSelectedBrief(null);
    setSelected(null);
    setRawDetail(null);
    setEditingOwnGoods(false);
    setEditorBusy(false);
    setDetailStatus("idle");
    setQuantity(1);
  }

  function setDialogOpen(open: boolean) {
    if (!open && !submittingRef.current && !editorBusy) {
      closeDialogForce();
    }
  }

  async function openDetail(product: SpotProductBrief) {
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    setSelectedBrief(product);
    setSelected(null);
    setRawDetail(null);
    setEditingOwnGoods(false);
    setEditorBusy(false);
    setDetailStatus("loading");
    setQuantity(1);

    try {
      const [detail, store] = await Promise.all([
        getSpotGoods(product.id, {
          dataSource,
          connectBaseUrl,
        }),
        !product.storeAddress && product.storeId
          ? getStore(product.storeId, {
              dataSource,
              connectBaseUrl,
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (
        detailRequestRef.current !== requestId ||
        detail.product.storeId !== product.storeId
      ) {
        if (detailRequestRef.current === requestId) setDetailStatus("error");
        return;
      }

      const resolvedBrief = store
        ? {
            ...product,
            storeName: store.name || product.storeName,
            storeAddress: store.address || product.storeAddress,
          }
        : product;
      setSelectedBrief(resolvedBrief);
      setRawDetail(detail);
      setSelected(mapSpotProductDetail(resolvedBrief, detail));
      setDetailStatus("idle");
    } catch {
      if (detailRequestRef.current === requestId) setDetailStatus("error");
    }
  }

  function handleOwnGoodsUpdated(updated: SpotGoods) {
    setRawDetail(updated);
    if (selectedBrief) {
      setSelected(mapSpotProductDetail(selectedBrief, updated));
      setSelectedBrief({
        ...selectedBrief,
        salePriceCents: updated.salePriceCents,
        stock: updated.stock,
      });
    }
    setLoadedGoods((current) =>
      updated.stock < 0
        ? current.filter((item) => item.id !== updated.id)
        : current.map((item) =>
            item.id === updated.id
              ? {
                  ...item,
                  salePriceCents: updated.salePriceCents,
                  stock: updated.stock,
                  updatedAt: updated.updatedAt,
                }
              : item,
          ),
    );
    if (updated.stock < 0) {
      closeDialogForce();
    } else {
      setQuantity((current) => clampPurchaseQuantity(current, updated.stock));
      setEditingOwnGoods(false);
    }
    router.refresh();
  }

  async function createOrder() {
    if (!selected || submittingRef.current) return;
    const product = selected;
    const orderVersion = `${product.id}:${product.updatedAt}`;
    if (unverifiedOrderVersion === orderVersion) return;
    const orderQuantity = quantity;
    if (!(await ensureAgreement(() => setDialogOpen(false)))) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const orders = await createSpotOrders(
        [
          {
            spotGoodsId: product.id,
            quantity: orderQuantity,
            updatedAt: product.updatedAt,
          },
        ],
        { dataSource, connectBaseUrl },
      );
      const order = orders[0];
      if (!order?.id) throw new Error("订单创建结果为空");
      if (order.status === "completed" && !order.bill && !order.billId) {
        submittingRef.current = false;
        setSubmitting(false);
        setDialogOpen(false);
        setSelfPurchaseOrderId(order.id);
        router.refresh();
        return;
      }
      toast.success("订单已创建，请继续完成支付");
      router.push(
        `/orders/spot/${order.id}?view=buyer&returnTo=${encodeURIComponent("/shop")}`,
      );
    } catch (error) {
      setUnverifiedOrderVersion(orderVersion);
      toast.error(
        error instanceof Error
          ? `${error.message}，请先到订单核对结果`
          : "创建结果暂无法确认，请先到订单核对结果",
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {!isControlledSearch ? (
        <section className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">集市</h1>
          <search className="w-full max-w-sm">
            <SearchInput
              aria-label="搜索现货商品"
              value={query}
              maxLength={200}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery("")}
              placeholder="搜索商品、店铺或条码"
            />
          </search>
        </section>
      ) : null}

      {error || searchError ? (
        <LoadFailure
          title="现货商品加载失败"
          description={error ?? searchError ?? undefined}
          onRetry={() => (error ? router.refresh() : void search.refresh())}
        />
      ) : products.length === 0 && !searching && !loadingMore && !hasMore ? (
        <Empty
          icon={<RiShoppingBag3Line className="size-5" />}
          title={query ? "没有匹配的商品" : "暂无在售商品"}
          action={
            query ? (
              <Button variant="outline" onClick={() => setQuery("")}>
                清空搜索
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="grid grid-cols-2 gap-4 xl:grid-cols-3">
          {products.map((product, index) => (
            <Card
              key={product.id}
              className="group min-w-0 overflow-hidden rounded-2xl border-border/60 py-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md motion-reduce:transform-none"
            >
              <button
                type="button"
                aria-label={`选购${product.title}`}
                onClick={() => {
                  void openDetail(product);
                }}
                className="flex h-full w-full cursor-pointer flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <div className="relative w-full overflow-hidden">
                  <ManagedImage
                    soldOut={product.stock === 0}
                    src={product.imageUrl}
                    loading={index < 4 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : undefined}
                    sizes="(max-width: 1024px) 45vw, (max-width: 1280px) 30vw, 320px"
                    alt={product.title}
                    fit="contain"
                    className="aspect-[4/3] w-full"
                  />
                  {product.stock > 0 && product.stock <= 5 ? (
                    <Badge
                      variant="attention"
                      className="pointer-events-none absolute top-2.5 right-2.5 shadow-xs"
                    >
                      仅剩 {product.stock} 件
                    </Badge>
                  ) : null}
                </div>
                <CardContent className="flex w-full min-w-0 flex-1 flex-col gap-2 px-4 pt-3.5 pb-3.5">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold transition-colors group-hover:text-primary">
                      {product.title}
                    </h2>
                    {product.description ? (
                      <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">
                        {product.description}
                      </p>
                    ) : (
                      <div className="min-h-10" />
                    )}
                  </div>
                  <div className="mt-auto flex items-baseline gap-2 pt-1">
                    <span className="inline-flex items-baseline font-bold tabular-nums text-primary">
                      <span className="text-xs font-semibold">¥</span>
                      <span className="text-xl leading-none tracking-tight">
                        {formatPrice(product.salePriceCents).replace(/^¥/, "")}
                      </span>
                    </span>
                    {product.originalPriceCents > product.salePriceCents ? (
                      <span className="text-xs tabular-nums text-muted-foreground line-through">
                        {formatPrice(product.originalPriceCents)}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex w-full items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1">
                      <RiStore2Line
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{product.storeName}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {product.stock === 0 ? "已售罄" : `余 ${product.stock}`}
                    </span>
                  </div>
                </CardContent>
              </button>
            </Card>
          ))}
        </section>
      )}

      {!error && !searchError ? (
        <InfiniteListStatus
          hasMore={hasMore}
          loading={searching || loadingMore}
          error={loadMoreError}
          hasItems={totalCount > 0}
          showEndMessage={currentPage > 1}
          onLoadMore={() => void loadMore()}
          loadingFallback={<SpotGoodsLoadingSkeletons />}
        />
      ) : null}

      <Dialog open={Boolean(selectedBrief)} onOpenChange={setDialogOpen}>
        <DialogContent
          className={`flex max-h-[85dvh] flex-col overflow-hidden ${editingOwnGoods ? "sm:max-w-lg" : "sm:max-w-2xl"}`}
          showCloseButton={!submitting && !editorBusy}
        >
          {selectedBrief ? (
            <>
              <DialogHeader>
                <DialogTitle className="truncate pr-8 text-xl">
                  {editingOwnGoods ? "管理上架商品" : selectedBrief.title}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  {editingOwnGoods
                    ? "调整商品售价、库存、下架或前往商品模板编辑"
                    : "商品详情与购买操作"}
                </DialogDescription>
              </DialogHeader>
              {detailStatus === "loading" ? (
                <div className="flex min-h-72 items-center justify-center">
                  <Spinner className="size-6" />
                </div>
              ) : detailStatus === "error" || !selected ? (
                <LoadFailure
                  className="min-h-64"
                  surface="plain"
                  title="商品详情加载失败"
                  onRetry={() => void openDetail(selectedBrief)}
                />
              ) : editingOwnGoods && rawDetail ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="touch"
                    className="h-auto w-full shrink-0 min-w-0 justify-start gap-3 rounded-xl border bg-secondary/40 px-3 py-2.5 text-left hover:bg-secondary/70"
                    aria-label="编辑商品模板"
                    title="前往商品模板编辑名称、图片与规格"
                    disabled={editorBusy}
                    onClick={() => {
                      if (editorBusy) return;
                      setDialogOpen(false);
                      router.push(
                        `/group/templates?store=${encodeURIComponent(rawDetail.product.storeId)}&edit=${encodeURIComponent(rawDetail.product.id)}`,
                      );
                    }}
                  >
                    <ManagedImage
                      soldOut={rawDetail.stock === 0}
                      src={rawDetail.product.mainImageUrl}
                      alt=""
                      fit="contain"
                      className="size-12 shrink-0 rounded-lg"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium leading-5">
                        {rawDetail.product.title}
                      </span>
                      <span className="truncate text-xs leading-4 text-muted-foreground">
                        {rawDetail.product.description ||
                          "点击修改商品模板信息"}
                      </span>
                    </span>
                    <RiEditLine
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Button>
                  <SpotGoodsEditor
                    key={rawDetail.id}
                    goods={rawDetail}
                    serviceOptions={serviceOptions}
                    onBusyChange={setEditorBusy}
                    onUpdated={handleOwnGoodsUpdated}
                  />
                </>
              ) : (
                <>
                  <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-[15rem_minmax(0,1fr)]">
                      <ManagedImage
                        soldOut={selected.stock === 0}
                        src={selected.imageUrl}
                        sizes="(max-width: 640px) calc(100vw - 48px), 320px"
                        alt={selected.title}
                        fit="contain"
                        preview
                        className="aspect-square w-full rounded-xl"
                      />
                      <div className="min-w-0 space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-baseline gap-2">
                            <span className="inline-flex items-baseline font-bold tabular-nums text-primary">
                              <span className="text-sm font-semibold">¥</span>
                              <span className="text-3xl leading-none tracking-tight">
                                {formatPrice(selected.salePriceCents).replace(
                                  /^¥/,
                                  "",
                                )}
                              </span>
                            </span>
                            {selected.originalPriceCents >
                            selected.salePriceCents ? (
                              <span className="text-sm tabular-nums text-muted-foreground line-through">
                                {formatPrice(selected.originalPriceCents)}
                              </span>
                            ) : null}
                          </div>
                          <Badge
                            className="tabular-nums"
                            variant={
                              selected.stock <= 0
                                ? "neutral"
                                : selected.stock <= 5
                                  ? "attention"
                                  : "secondary"
                            }
                          >
                            {selected.stock === -1
                              ? "已下架"
                              : selected.stock === 0
                                ? "已售罄"
                                : `库存 ${selected.stock}`}
                          </Badge>
                        </div>
                        <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 rounded-xl bg-secondary/45 p-3.5 text-sm">
                          {selected.description ? (
                            <>
                              <dt className="text-muted-foreground">规格</dt>
                              <dd className="whitespace-pre-wrap break-words">
                                {selected.description}
                              </dd>
                            </>
                          ) : null}
                          <dt className="text-muted-foreground">店铺</dt>
                          <dd className="truncate font-medium">
                            {selected.storeName}
                          </dd>
                          {selected.storeAddress ? (
                            <>
                              <dt className="text-muted-foreground">地址</dt>
                              <dd className="truncate">
                                {selected.storeAddress}
                              </dd>
                            </>
                          ) : null}
                          <dt className="text-muted-foreground">售卖人</dt>
                          <dd className="flex min-w-0 items-center gap-2">
                            <Avatar className="size-6" aria-hidden="true">
                              {selected.sellerAvatarUrl ? (
                                <AvatarImage
                                  src={selected.sellerAvatarUrl}
                                  alt=""
                                />
                              ) : null}
                              <AvatarFallback className="text-xs">
                                {Array.from(selected.sellerName.trim())[0] ||
                                  "人"}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate">
                              {selected.sellerName}
                            </span>
                            {isOwnGoods ? (
                              <Badge variant="secondary" className="shrink-0">
                                我上架的
                              </Badge>
                            ) : null}
                          </dd>
                        </dl>
                        {selected.stock > 0 ? (
                          <div className="flex items-center justify-between rounded-xl border px-3.5 py-2.5">
                            <span className="text-sm text-muted-foreground">
                              购买数量
                            </span>
                            <QuantityStepper
                              label="购买数量"
                              value={quantity}
                              max={selected.stock}
                              onValueChange={(value) =>
                                setQuantity(
                                  clampPurchaseQuantity(value, selected.stock),
                                )
                              }
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {unverifiedOrderVersion ===
                    `${selected.id}:${selected.updatedAt}` ? (
                      <p className="mt-4 text-sm text-muted-foreground">
                        创建结果待核实。请先到订单查看，避免重复下单。
                      </p>
                    ) : null}
                  </div>
                  <DialogFooter className="shrink-0">
                    {isOwnGoods && rawDetail ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => setEditingOwnGoods(true)}
                      >
                        <RiEditLine
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        编辑商品
                      </Button>
                    ) : null}
                    {unverifiedOrderVersion ===
                    `${selected.id}:${selected.updatedAt}` ? (
                      <Button variant="outline" asChild>
                        <Link href="/orders?type=spot&view=buyer">
                          查看我的订单
                        </Link>
                      </Button>
                    ) : null}
                    <Button
                      className="tabular-nums"
                      onClick={createOrder}
                      disabled={
                        submitting ||
                        selected.stock <= 0 ||
                        unverifiedOrderVersion ===
                          `${selected.id}:${selected.updatedAt}`
                      }
                    >
                      {submitting ? <Spinner data-icon="inline-start" /> : null}
                      {selected.stock <= 0
                        ? selected.stock === -1
                          ? "已下架"
                          : "暂时售罄"
                        : `创建订单 · ${formatPrice(selected.salePriceCents * quantity)}`}
                    </Button>
                  </DialogFooter>
                </>
              )}
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selfPurchaseOrderId)}
        onOpenChange={(open) => {
          if (!open) setSelfPurchaseOrderId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>无需支付</DialogTitle>
            <DialogDescription>
              这是你自己上架的商品，无需支付。订单已完成，库存已扣减
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelfPurchaseOrderId(null)}
            >
              关闭
            </Button>
            <Button
              onClick={() => {
                const orderId = selfPurchaseOrderId;
                if (!orderId) return;
                setSelfPurchaseOrderId(null);
                router.push(
                  `/orders/spot/${orderId}?view=buyer&returnTo=${encodeURIComponent("/shop")}`,
                );
              }}
            >
              查看订单
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SpotGoodsLoadingSkeletons() {
  return (
    <div
      className="grid grid-cols-2 gap-4 xl:grid-cols-3"
      aria-label="正在加载更多商品"
      aria-live="polite"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <Card
          key={index}
          className="overflow-hidden rounded-2xl border-border/60 py-0"
        >
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <CardContent className="space-y-3 px-4 pt-3.5 pb-3.5">
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-6 w-1/3" />
            <div className="flex items-center justify-between pt-1">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3.5 w-10" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function getSpotGoodsKey(goods: SpotGoodsBrief) {
  return goods.id;
}
