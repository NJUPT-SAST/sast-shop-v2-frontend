"use client";

import { waitForDrawerHistoryCleanup } from "@workspace/ui/lib/drawer-history";
import { BrandIllustration } from "@/components/brand-illustration";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMobileRouter as useRouter } from "@/components/mobile-navigation-feedback";
import {
  RiCheckboxCircleLine,
  RiEditLine,
  RiStore2Line,
} from "@remixicon/react";
import {
  createSpotOrders,
  getBill,
  getSpotGoods,
  getStore,
  listSpotGoods,
  listPaymentQrCodes,
  payBill,
  type DataSource,
  type ListSpotGoodsResult,
  type PaymentBill,
  type ServiceOptions,
  type SpotGoods,
  type SpotGoodsBrief,
} from "@sast-shop/api";
import { formatPrice, hasMoreSpotGoods } from "@sast-shop/domain";
import { Badge } from "@workspace/ui/components/badge";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Empty } from "@workspace/ui/components/empty";
import { InfiniteListStatus } from "@/components/infinite-list-status";
import { LoadFailure } from "@/components/load-failure";
import { SearchInput } from "@workspace/ui/components/search-input";
import { StickySearchBar } from "@/components/sticky-search-bar";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@workspace/ui/components/responsive-dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { QuantityStepper } from "@workspace/ui/components/quantity-stepper";
import { toast } from "sonner";
import { useInfinitePage } from "@workspace/ui/hooks/use-infinite-page";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";

import {
  readDefaultPaymentPlatform,
  type PaymentPlatform,
} from "@/lib/payment-preferences";
import { ManagedImage } from "./managed-image";
import { PaymentDialog, type PaymentDialogStatus } from "./payment-dialog";
import { SpotGoodsEditor } from "./spot-goods-editor";
import { useTransactionAgreement } from "./transaction-agreement-provider";

type SpotProductBrief = {
  id: string;
  stock: number;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  barcode: string;
  imageUrl: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
};

type SpotProduct = SpotProductBrief & {
  stock: number;
  sellerId: string;
  seller: string;
  sellerAvatarUrl: string;
  updatedAt: string;
};

type CheckoutDraft = {
  product: SpotProduct;
  quantity: number;
  status: PaymentDialogStatus;
  bill: PaymentBill | null;
  errorMessage?: string;
};

export function SpotMarketplace({
  dataSource,
  connectBaseUrl,
  initialPage,
  currentUserId = null,
  error,
  query: controlledQuery,
  onQueryChange,
  onCommitSearch,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  initialPage: ListSpotGoodsResult;
  currentUserId?: string | null;
  error: string | null;
  query?: string;
  onQueryChange?: (query: string) => void;
  onCommitSearch?: (term: string) => void;
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const serviceOptions: ServiceOptions = { dataSource, connectBaseUrl };
  const [uncontrolledQuery, setUncontrolledQuery] = useState("");
  const isControlledSearch = controlledQuery !== undefined;
  const query = isControlledSearch ? controlledQuery : uncontrolledQuery;
  const setQuery = onQueryChange ?? setUncontrolledQuery;
  const [keyword, setKeyword] = useState("");
  const normalizedQuery = query.trim();
  useEffect(() => {
    const timeout = window.setTimeout(() => setKeyword(query.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [query]);
  const search = useCachedResource({
    cacheKey: JSON.stringify([
      "mobile:shop:search",
      dataSource,
      connectBaseUrl,
      initialPage.pageSize,
      keyword,
    ]),
    staleTime: 60_000,
    refreshKey: initialPage,
    load: () =>
      keyword
        ? listSpotGoods({
            dataSource,
            connectBaseUrl,
            keyword,
            page: 1,
            pageSize: initialPage.pageSize,
          })
        : Promise.resolve(initialPage),
  });
  const searching =
    normalizedQuery !== keyword ||
    Boolean(keyword && !search.data && !search.error);
  const pageError =
    normalizedQuery !== keyword
      ? null
      : keyword
        ? search.error
          ? "现货商品暂不可用，请稍后再试"
          : null
        : error;
  const page =
    normalizedQuery !== keyword
      ? undefined
      : keyword
        ? search.data
        : initialPage;
  const firstPage = useMemo(
    () => ({
      items: page?.goods ?? [],
      currentPage: page?.currentPage ?? 1,
      pageSize: page?.pageSize ?? initialPage.pageSize,
      totalCount: page?.totalCount ?? 0,
      hasMore: page ? hasMoreSpotGoods(page) : false,
    }),
    [page, initialPage.pageSize],
  );
  const loadPage = useCallback(
    async (page: number) => {
      const result = await listSpotGoods({
        dataSource,
        connectBaseUrl,
        keyword,
        page,
        pageSize: initialPage.pageSize,
      });
      return {
        items: result.goods,
        currentPage: result.currentPage,
        pageSize: result.pageSize,
        totalCount: result.totalCount,
        hasMore: hasMoreSpotGoods(result),
      };
    },
    [connectBaseUrl, dataSource, initialPage.pageSize, keyword],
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
    identity: JSON.stringify([
      dataSource,
      connectBaseUrl,
      normalizedQuery,
      keyword,
    ]),
  });

  const spotGoods = useMemo(
    () =>
      loadedGoods.map((goods) => ({
        id: goods.id,
        stock: goods.stock,
        title: goods.product.title,
        description: goods.product.description,
        price: goods.salePriceCents,
        originalPrice: goods.product.priceCents,
        barcode: goods.product.barcode,
        imageUrl: goods.product.mainImageUrl,
        storeId: goods.store.id,
        storeName: goods.store.name,
        storeAddress: goods.store.address,
      })),
    [loadedGoods],
  );
  const [selectedBrief, setSelectedBrief] = useState<SpotProductBrief | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<SpotProduct | null>(
    null,
  );
  const [rawDetail, setRawDetail] = useState<SpotGoods | null>(null);
  const [editingOwnGoods, setEditingOwnGoods] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [confirmingDelist, setConfirmingDelist] = useState(false);
  const [detailStatus, setDetailStatus] = useState<
    "idle" | "loading" | "error"
  >("idle");
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft | null>(
    null,
  );
  const [selfPurchaseOrderId, setSelfPurchaseOrderId] = useState<string | null>(
    null,
  );
  const [quantity, setQuantity] = useState(1);
  const [defaultPlatform, setDefaultPlatform] =
    useState<PaymentPlatform>("wechat");
  const [paymentQrCodes, setPaymentQrCodes] = useState<
    Partial<Record<PaymentPlatform, string>>
  >({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const checkoutRef = useRef(false);
  const checkoutGenerationRef = useRef(0);
  const detailRequestRef = useRef(0);
  const maxQuantity = selectedProduct?.stock ?? 1;
  const isOutOfStock = (selectedProduct?.stock ?? 1) <= 0;
  const isOwnGoods = Boolean(
    currentUserId &&
    selectedProduct &&
    selectedProduct.sellerId === currentUserId,
  );

  useEffect(() => {
    let isMounted = true;

    void Promise.resolve().then(() => {
      if (isMounted) {
        setDefaultPlatform(readDefaultPaymentPlatform());
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  function closeDetail() {
    detailRequestRef.current += 1;
    setDetailOpen(false);
    setEditingOwnGoods(false);
    setConfirmingDelist(false);
    setEditorBusy(false);
  }

  function closeCheckout() {
    checkoutGenerationRef.current += 1;
    setCheckoutDraft(null);
  }

  async function openDetail(product: SpotProductBrief) {
    const trimmedQuery = query.trim();
    if (trimmedQuery) {
      onCommitSearch?.(trimmedQuery);
    }
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    setSelectedBrief(product);
    setDetailOpen(true);
    setSelectedProduct(null);
    setRawDetail(null);
    setEditingOwnGoods(false);
    setConfirmingDelist(false);
    setEditorBusy(false);
    setDetailStatus("loading");
    setQuantity(1);

    try {
      const [detail, store] = await Promise.all([
        getSpotGoods(product.id, serviceOptions),
        !product.storeAddress && product.storeId
          ? getStore(product.storeId, serviceOptions).catch(() => null)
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
      setSelectedProduct(mapSpotProductDetail(resolvedBrief, detail));
      setDetailStatus("idle");
    } catch {
      if (detailRequestRef.current === requestId) setDetailStatus("error");
    }
  }

  function handleOwnGoodsUpdated(updated: SpotGoods) {
    setRawDetail(updated);
    if (selectedBrief) {
      setSelectedProduct(mapSpotProductDetail(selectedBrief, updated));
      setSelectedBrief({
        ...selectedBrief,
        price: updated.salePriceCents,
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
      closeDetail();
    } else {
      setQuantity((current) => Math.max(1, Math.min(current, updated.stock)));
      setEditingOwnGoods(false);
      setConfirmingDelist(false);
    }
    router.refresh();
  }

  async function startCheckout() {
    if (!detailOpen || !selectedProduct) return;

    await beginCheckout(selectedProduct, quantity);
  }

  async function beginCheckout(product: SpotProduct, checkoutQuantity: number) {
    if (checkoutRef.current || submittingRef.current) return;
    if (
      !(await ensureAgreement(closeDetail)) ||
      checkoutRef.current ||
      submittingRef.current
    )
      return;
    checkoutRef.current = true;
    const generation = ++checkoutGenerationRef.current;
    const currentDefaultPlatform = readDefaultPaymentPlatform();

    setDefaultPlatform(currentDefaultPlatform);
    setPaymentQrCodes({});
    setSubmitted(false);
    setSubmitting(true);

    let createdBill: PaymentBill | null = null;

    try {
      const createdOrders = await createSpotOrders(
        [
          {
            spotGoodsId: product.id,
            quantity: checkoutQuantity,
            updatedAt: product.updatedAt,
          },
        ],
        serviceOptions,
      );
      const createdOrder = createdOrders[0];
      if (generation !== checkoutGenerationRef.current) return;
      if (
        createdOrder?.id &&
        createdOrder.status === "completed" &&
        !createdOrder.bill &&
        !createdOrder.billId
      ) {
        closeDetail();
        await waitForDrawerHistoryCleanup();
        if (generation !== checkoutGenerationRef.current) return;
        setSelfPurchaseOrderId(createdOrder.id);
        router.refresh();
        return;
      }
      const createdPayeeId = createdOrder?.bill?.payee?.id;

      if (!createdOrder?.bill?.updatedAt || !createdPayeeId) {
        throw new Error("missing bill");
      }

      const payeeId = createdPayeeId;

      if (product.sellerId !== payeeId) {
        throw new Error("bill payee mismatch");
      }

      createdBill = createdOrder.bill;
      closeDetail();
      setCheckoutDraft({
        product,
        quantity: checkoutQuantity,
        status: "loading",
        bill: createdBill,
      });
      const mappedQrCodes = await loadSellerPaymentQrCodes(payeeId);

      if (generation !== checkoutGenerationRef.current) return;

      setPaymentQrCodes(mappedQrCodes);
      setDefaultPlatform(
        resolveAvailablePaymentPlatform(mappedQrCodes, currentDefaultPlatform),
      );
      setCheckoutDraft({
        product,
        quantity: checkoutQuantity,
        status: "ready",
        bill: createdBill,
      });
    } catch {
      if (generation !== checkoutGenerationRef.current) return;
      closeDetail();
      setCheckoutDraft({
        product,
        quantity: checkoutQuantity,
        status: "error",
        bill: createdBill,
        errorMessage: createdBill
          ? "收款码暂不可用，请稍后重试。"
          : "支付账单暂不可用，请稍后再试。",
      });
    } finally {
      checkoutRef.current = false;
      setSubmitting(false);
    }
  }

  async function retryCheckoutQrCodes(draft: CheckoutDraft) {
    const payeeId = draft.bill?.payee?.id;

    if (
      !payeeId ||
      !draft.bill?.updatedAt ||
      draft.product.sellerId !== payeeId
    ) {
      toast.error("下单结果暂不确定，请先到订单列表核对，避免重复下单");
      closeCheckout();
      await waitForDrawerHistoryCleanup();
      router.push("/orders?type=spot&view=buyer");
      return;
    }

    if (checkoutRef.current || submittingRef.current) return;
    checkoutRef.current = true;
    const generation = checkoutGenerationRef.current;

    const currentDefaultPlatform = readDefaultPaymentPlatform();

    setDefaultPlatform(currentDefaultPlatform);
    setPaymentQrCodes({});
    setCheckoutDraft({
      ...draft,
      status: "loading",
      errorMessage: undefined,
    });
    setSubmitting(true);

    try {
      const mappedQrCodes = await loadSellerPaymentQrCodes(payeeId);

      if (generation !== checkoutGenerationRef.current) return;

      setPaymentQrCodes(mappedQrCodes);
      setDefaultPlatform(
        resolveAvailablePaymentPlatform(mappedQrCodes, currentDefaultPlatform),
      );
      setCheckoutDraft({
        ...draft,
        status: "ready",
        errorMessage: undefined,
      });
    } catch (error) {
      if (generation !== checkoutGenerationRef.current) return;
      setCheckoutDraft({
        ...draft,
        status: "error",
        errorMessage:
          error instanceof Error
            ? error.message
            : "收款码暂不可用，请稍后重试。",
      });
    } finally {
      checkoutRef.current = false;
      setSubmitting(false);
    }
  }

  async function loadSellerPaymentQrCodes(sellerId: string) {
    const qrCodes = await listPaymentQrCodes({
      ...serviceOptions,
      ownerId: sellerId,
    });

    return qrCodes.reduce<Partial<Record<PaymentPlatform, string>>>(
      (mappedQrCodes, qrCode) => ({
        ...mappedQrCodes,
        [qrCode.channel]: qrCode.content,
      }),
      {},
    );
  }

  async function submitPayment(platform: PaymentPlatform) {
    const draft = checkoutDraft;
    const bill = draft?.bill;
    if (
      draft?.status !== "ready" ||
      !bill?.updatedAt ||
      submittingRef.current ||
      submitted
    ) {
      return;
    }

    if (!(await ensureAgreement(closeCheckout)) || submittingRef.current)
      return;
    const generation = checkoutGenerationRef.current;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const paidBill = await payBill(
        {
          billId: bill.id,
          lifecycleRound: bill.lifecycleRound,
          channel: platform,
          updatedAt: bill.updatedAt,
        },
        serviceOptions,
      );
      if (generation !== checkoutGenerationRef.current) {
        router.refresh();
        return;
      }
      setSubmitted(true);
      setCheckoutDraft((current) =>
        current?.bill?.id === bill.id
          ? {
              ...current,
              status: "submitted",
              bill: paidBill,
            }
          : current,
      );
      toast.success("订单已提交，等待收款确认");
    } catch (error) {
      let latestBill: PaymentBill;

      try {
        latestBill = await getBill(bill.id, serviceOptions);
      } catch {
        if (generation !== checkoutGenerationRef.current) {
          router.refresh();
          return;
        }
        closeCheckout();
        router.refresh();
        toast.error("无法确认支付结果，正在刷新订单，请核对后再操作");
        return;
      }

      if (generation !== checkoutGenerationRef.current) {
        router.refresh();
        return;
      }

      if (latestBill.status === "completed") {
        closeCheckout();
        router.refresh();
        toast.info("订单已完成，正在刷新订单状态");
      } else if (latestBill.status === "submitted") {
        setSubmitted(true);
        setCheckoutDraft((current) =>
          current?.bill?.id === bill.id
            ? { ...current, status: "submitted", bill: latestBill }
            : current,
        );
        toast.info("已读取最新支付状态");
      } else {
        closeCheckout();
        router.refresh();
        toast.error(
          latestBill.status === "unpaid"
            ? "支付确认未完成，账单已刷新，请核对后重试"
            : error instanceof Error
              ? error.message
              : "账单状态已更新，请核对后重试",
        );
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const amount = checkoutDraft
    ? (checkoutDraft.bill?.amountCents ??
      checkoutDraft.product.price * checkoutDraft.quantity)
    : 0;
  const verifyCode = checkoutDraft?.bill?.verifyCode ?? "";

  return (
    <div className="flex flex-1 flex-col gap-3">
      {!isControlledSearch ? (
        <StickySearchBar className="-mt-1">
          <SearchInput
            aria-label="搜索现货商品"
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery("")}
            placeholder="搜索商品、规格、店铺或条码"
          />
        </StickySearchBar>
      ) : null}

      {searching ? <SpotGoodsLoadingSkeletons /> : null}
      {pageError ? (
        <LoadFailure
          variant="page"
          title="现货加载失败"
          description={pageError}
          onRetry={() => (keyword ? void search.refresh() : router.refresh())}
        />
      ) : null}

      {!pageError && !searching && spotGoods.length > 0 ? (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {spotGoods.map((product, index) => (
            <button
              key={product.id}
              type="button"
              className="rounded-2xl text-left outline-none transition-transform active:scale-[0.99] focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transform-none"
              onClick={() => {
                void openDetail(product);
              }}
            >
              <Card className="h-full overflow-hidden rounded-2xl border-border/60 py-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-primary/30">
                <div className="relative overflow-hidden">
                  <ManagedImage
                    fit="contain"
                    soldOut={product.stock === 0}
                    src={product.imageUrl}
                    loading={index < 4 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : undefined}
                    alt={product.title}
                    sizes="(max-width: 640px) calc((100vw - 48px) / 2), 288px"
                    className="aspect-square"
                  />
                  {product.stock > 0 && product.stock <= 5 ? (
                    <Badge
                      variant="attention"
                      className="pointer-events-none absolute top-2 right-2 px-1.5 py-0 text-[11px] shadow-xs"
                    >
                      仅剩 {product.stock}
                    </Badge>
                  ) : null}
                </div>
                <CardHeader className="gap-1 px-3 pt-2.5 pb-1">
                  <CardTitle className="line-clamp-2 text-sm leading-snug">
                    {product.title}
                  </CardTitle>
                  {product.description ? (
                    <p className="line-clamp-1 text-xs text-muted-foreground">
                      {product.description}
                    </p>
                  ) : null}
                </CardHeader>
                <CardContent className="flex flex-col gap-1.5 px-3 pt-0.5 pb-3">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span className="inline-flex min-w-0 items-baseline font-bold tabular-nums text-primary">
                      <span className="text-xs font-semibold">¥</span>
                      <span className="truncate text-lg leading-none tracking-tight">
                        {formatPrice(product.price).replace(/^¥/, "")}
                      </span>
                    </span>
                    {product.originalPrice > product.price ? (
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground line-through">
                        {formatPrice(product.originalPrice)}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1">
                      <RiStore2Line
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{product.storeName}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {product.stock === 0 ? "售罄" : `余${product.stock}`}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </button>
          ))}
        </section>
      ) : null}

      {!pageError &&
      !searching &&
      spotGoods.length === 0 &&
      !loadingMore &&
      !hasMore ? (
        <Empty
          illustration={
            <BrandIllustration
              name={keyword ? "search-empty" : "spot-empty"}
              size={112}
            />
          }
          className="flex-1"
          title={keyword ? "没有匹配的商品" : "暂无在售商品"}
          action={
            keyword ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setQuery("")}
              >
                清空搜索
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {!pageError && !searching ? (
        <InfiniteListStatus
          hasMore={hasMore}
          loading={loadingMore}
          error={loadMoreError}
          hasItems={totalCount > 0}
          showEndMessage={currentPage > 1}
          onLoadMore={() => void loadMore()}
          loadingFallback={<SpotGoodsLoadingSkeletons />}
          endMessageClassName="pt-6"
        />
      ) : null}

      <ResponsiveDialog
        forceDrawer
        open={detailOpen}
        dismissible={!submitting && !editorBusy}
        onOpenChange={(open) => {
          if (!open && !checkoutRef.current && !editorBusy) closeDetail();
        }}
      >
        {selectedBrief ? (
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader>
              {!editingOwnGoods && isOwnGoods && rawDetail ? (
                <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] items-center gap-1">
                  <span aria-hidden="true" />
                  <ResponsiveDialogTitle className="min-w-0 truncate">
                    {selectedBrief.title}
                  </ResponsiveDialogTitle>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="relative h-8 shrink-0 rounded-full px-2.5 text-xs after:absolute after:-inset-x-1 after:-inset-y-1.5"
                      disabled={submitting}
                      onClick={() => setEditingOwnGoods(true)}
                    >
                      <RiEditLine
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      编辑商品
                    </Button>
                  </div>
                </div>
              ) : (
                <ResponsiveDialogTitle className="min-w-0 truncate">
                  {editingOwnGoods
                    ? confirmingDelist
                      ? "确认下架商品"
                      : "管理上架商品"
                    : selectedBrief.title}
                </ResponsiveDialogTitle>
              )}
              <ResponsiveDialogDescription className="sr-only">
                {editingOwnGoods
                  ? "调整商品售价、库存、下架或前往商品模板编辑"
                  : "商品详情与购买操作"}
              </ResponsiveDialogDescription>
            </ResponsiveDialogHeader>

            {detailStatus === "loading" ? (
              <div className="flex min-h-64 items-center justify-center px-4">
                <Spinner className="size-6" />
              </div>
            ) : detailStatus === "error" || !selectedProduct ? (
              <LoadFailure
                className="min-h-56 px-4"
                surface="plain"
                title="商品详情加载失败"
                onRetry={() => void openDetail(selectedBrief)}
              />
            ) : editingOwnGoods && rawDetail ? (
              <>
                {!confirmingDelist ? (
                  <div className="shrink-0 px-4 pb-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="touch"
                      className="h-auto w-full min-w-0 justify-start gap-3 rounded-xl border bg-secondary/40 px-3 py-2.5 text-left"
                      aria-label="编辑商品模板"
                      title="前往商品模板编辑"
                      disabled={editorBusy}
                      onClick={() => {
                        if (editorBusy) return;
                        closeDetail();
                        void waitForDrawerHistoryCleanup().then(() => {
                          router.push(
                            `/group/templates?store=${encodeURIComponent(rawDetail.product.storeId)}&edit=${encodeURIComponent(rawDetail.product.id)}`,
                          );
                        });
                      }}
                    >
                      <ManagedImage
                        fit="contain"
                        soldOut={rawDetail.stock === 0}
                        src={rawDetail.product.mainImageUrl}
                        alt=""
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
                  </div>
                ) : null}
                <SpotGoodsEditor
                  key={rawDetail.id}
                  goods={rawDetail}
                  serviceOptions={serviceOptions}
                  onConfirmDelistChange={setConfirmingDelist}
                  onBusyChange={setEditorBusy}
                  onUpdated={handleOwnGoodsUpdated}
                />
              </>
            ) : (
              <>
                <div
                  data-vaul-no-drag
                  className="app-scrollbar min-h-0 flex-1 overflow-y-auto px-4"
                >
                  <div className="flex flex-col gap-4 pb-2">
                    <ManagedImage
                      preview
                      fit="contain"
                      soldOut={selectedProduct.stock === 0}
                      src={selectedProduct.imageUrl}
                      alt={selectedProduct.title}
                      sizes="(max-width: 640px) calc(100vw - 32px), 608px"
                      className="h-[min(17.5rem,32dvh)] w-full shrink-0 rounded-xl"
                    />
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="inline-flex items-baseline font-bold tabular-nums text-primary">
                          <span className="text-sm font-semibold">¥</span>
                          <span className="text-3xl leading-none tracking-tight">
                            {formatPrice(selectedProduct.price).replace(
                              /^¥/,
                              "",
                            )}
                          </span>
                        </span>
                        {selectedProduct.originalPrice >
                        selectedProduct.price ? (
                          <span className="text-sm tabular-nums text-muted-foreground line-through">
                            {formatPrice(selectedProduct.originalPrice)}
                          </span>
                        ) : null}
                      </div>
                      <Badge
                        className="tabular-nums"
                        variant={
                          selectedProduct.stock <= 0
                            ? "neutral"
                            : selectedProduct.stock <= 5
                              ? "attention"
                              : "secondary"
                        }
                      >
                        {selectedProduct.stock === -1
                          ? "已下架"
                          : selectedProduct.stock === 0
                            ? "已售罄"
                            : `库存 ${selectedProduct.stock}`}
                      </Badge>
                    </div>
                    <dl className="divide-y rounded-xl bg-secondary/50 px-3.5">
                      <SellerInfoRow
                        name={selectedProduct.seller}
                        avatarUrl={selectedProduct.sellerAvatarUrl}
                        isOwnGoods={isOwnGoods}
                      />
                      <InfoRow label="店铺" value={selectedProduct.storeName} />
                      {selectedProduct.storeAddress ? (
                        <InfoRow
                          label="地址"
                          value={selectedProduct.storeAddress}
                        />
                      ) : null}
                      {selectedProduct.description ? (
                        <InfoRow
                          label="商品规格"
                          value={selectedProduct.description}
                        />
                      ) : null}
                    </dl>
                  </div>
                </div>

                <ResponsiveDialogFooter className="flex-row items-center gap-3 border-t">
                  {!isOutOfStock ? (
                    <QuantityStepper
                      label="购买数量"
                      value={quantity}
                      max={maxQuantity}
                      onValueChange={setQuantity}
                    />
                  ) : null}
                  <Button
                    type="button"
                    className="h-auto min-h-11 flex-1 tabular-nums"
                    disabled={!detailOpen || isOutOfStock || submitting}
                    onClick={() => {
                      void startCheckout();
                    }}
                  >
                    {submitting ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <RiCheckboxCircleLine
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                    )}
                    {submitting
                      ? "正在创建订单"
                      : isOutOfStock
                        ? selectedProduct.stock === -1
                          ? "已下架"
                          : "暂时售罄"
                        : `创建订单 · ${formatPrice(selectedProduct.price * quantity)}`}
                  </Button>
                </ResponsiveDialogFooter>
              </>
            )}
          </ResponsiveDialogContent>
        ) : null}
      </ResponsiveDialog>

      <ResponsiveDialog
        forceDrawer
        open={selfPurchaseOrderId !== null}
        onOpenChange={(open) => {
          if (!open) setSelfPurchaseOrderId(null);
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>自购无需支付</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              这是你自己上架的商品，无需支付。订单已完成，库存已扣减
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelfPurchaseOrderId(null)}
            >
              继续逛逛
            </Button>
            <Button
              onClick={async () => {
                const orderId = selfPurchaseOrderId;
                if (!orderId) return;
                setSelfPurchaseOrderId(null);
                await waitForDrawerHistoryCleanup();
                router.push(`/orders/spot/${orderId}?view=buyer`);
              }}
            >
              查看订单
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <PaymentDialog
        open={checkoutDraft !== null}
        dismissible={!submitting}
        onOpenChange={(open) => {
          if (!open) closeCheckout();
        }}
        amountCents={amount}
        payeeName={checkoutDraft?.bill?.payee?.name ?? null}
        payeeAvatarUrl={checkoutDraft?.bill?.payee?.avatarUrl ?? null}
        verifyCode={verifyCode}
        qrCodes={paymentQrCodes}
        defaultPlatform={defaultPlatform}
        status={checkoutDraft?.status ?? "loading"}
        errorMessage={checkoutDraft?.errorMessage}
        submitting={submitting}
        onCancelPayment={() => {
          closeCheckout();
        }}
        onPay={(platform) => {
          void submitPayment(platform);
        }}
        onRetry={() => {
          if (checkoutDraft) {
            void retryCheckoutQrCodes(checkoutDraft);
          }
        }}
      />
    </div>
  );
}

function SpotGoodsLoadingSkeletons() {
  return (
    <div
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
      role="status"
      aria-label="正在加载更多商品"
      aria-live="polite"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <Card
          key={index}
          aria-hidden="true"
          className="overflow-hidden rounded-2xl border-border/60 py-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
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
        </Card>
      ))}
    </div>
  );
}

const PAYMENT_PLATFORM_ORDER: PaymentPlatform[] = ["wechat", "alipay"];

function resolveAvailablePaymentPlatform(
  qrCodes: Partial<Record<PaymentPlatform, string>>,
  preferredPlatform: PaymentPlatform,
) {
  const fallbackPlatform = PAYMENT_PLATFORM_ORDER.find(
    (platform) => qrCodes[platform],
  );

  return qrCodes[preferredPlatform] || !fallbackPlatform
    ? preferredPlatform
    : fallbackPlatform;
}

function mapSpotProductDetail(
  brief: SpotProductBrief,
  detail: SpotGoods,
): SpotProduct {
  return {
    ...brief,
    title: detail.product.title,
    description: detail.product.description,
    price: detail.salePriceCents,
    originalPrice: detail.product.priceCents,
    barcode: detail.product.barcode,
    imageUrl: detail.product.mainImageUrl,
    stock: detail.stock,
    sellerId: detail.sellerId,
    seller: detail.sellerName,
    sellerAvatarUrl: detail.sellerAvatarUrl,
    updatedAt: detail.updatedAt,
  };
}

function SellerInfoRow({
  name,
  avatarUrl,
  isOwnGoods = false,
}: {
  name: string;
  avatarUrl: string;
  isOwnGoods?: boolean;
}) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">售卖人</dt>
      <dd className="flex min-w-0 items-center justify-end gap-2 font-medium">
        <Avatar className="size-6">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
          <AvatarFallback className="text-xs">
            {name.trim().slice(0, 1) || "人"}
          </AvatarFallback>
        </Avatar>
        <span className="truncate">{name}</span>
        {isOwnGoods ? (
          <Badge variant="secondary" className="shrink-0">
            我上架的
          </Badge>
        ) : null}
      </dd>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{value}</dd>
    </div>
  );
}

function getSpotGoodsKey(goods: SpotGoodsBrief) {
  return goods.id;
}
