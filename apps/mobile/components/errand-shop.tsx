"use client";

import { waitForDrawerHistoryCleanup } from "@workspace/ui/lib/drawer-history";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMobileRouter as useRouter } from "@/components/mobile-navigation-feedback";
import {
  RiAddLine,
  RiEditLine,
  RiMapPinLine,
  RiShoppingCartLine,
} from "@remixicon/react";
import {
  createErrandDemand,
  listProductTemplatesPage,
  updateErrandDemand,
  type DataSource,
  type PageResult,
  type ProductTemplate,
  type ProductCategory,
  type ServiceOptions,
  type Store,
} from "@sast-shop/api";
import { formatPrice, parseYuanToCents } from "@sast-shop/domain";
import { Button } from "@workspace/ui/components/button";
import { Card } from "@workspace/ui/components/card";
import { Empty } from "@workspace/ui/components/empty";
import { InfiniteListStatus } from "@/components/infinite-list-status";
import { LoadFailure } from "@/components/load-failure";
import { Input } from "@workspace/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group";
import { QuantityStepper } from "@workspace/ui/components/quantity-stepper";
import { SearchInput } from "@workspace/ui/components/search-input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@workspace/ui/components/responsive-dialog";
import { toast } from "sonner";
import { useInfinitePage } from "@workspace/ui/hooks/use-infinite-page";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";

import { BrandIllustration } from "@/components/brand-illustration";
import {
  getDefaultErrandDeadline,
  getMinimumErrandDeadline,
  isValidErrandDeadline,
  toDateTimeLocalValue,
} from "@/lib/errand-delivery-time";
import { calculateErrandCartTotal } from "@/lib/errand-cart-total";
import { ManagedImage } from "./managed-image";
import { MobileFixedFooter } from "./mobile-fixed-footer";
import { StickySearchBar } from "./sticky-search-bar";
import { useTransactionAgreement } from "./transaction-agreement-provider";
import { StoreEditDialog } from "./store-edit-dialog";
import { cn } from "@workspace/ui/lib/utils";

type ErrandShopProps = {
  dataSource: DataSource;
  connectBaseUrl: string;
  store: Store;
  initialPage: PageResult<ProductTemplate>;
  categories?: ProductCategory[];
  initialCategoryId?: string | null;
  hasUncategorizedProducts?: boolean;
  editDemandId?: string | null;
  editUpdatedAt?: string | null;
  editLifecycleRound?: string;
  editInitialItems?: ErrandCartItem[] | null;
  editDeadline?: string | null;
};

type ErrandCartItem = {
  template: ProductTemplate;
  quantity: number;
  serviceFeePerUnitCents: number;
};

const MAX_QUANTITY = 20;
const MONEY_DRAFT_PATTERN = /^\d*(?:\.\d{0,2})?$/;

export function ErrandShop({
  dataSource,
  connectBaseUrl,
  store,
  initialPage,
  categories = [],
  initialCategoryId = null,
  hasUncategorizedProducts = false,
  editDemandId = null,
  editUpdatedAt = null,
  editLifecycleRound,
  editInitialItems = null,
  editDeadline = null,
}: ErrandShopProps) {
  const initialFilter = initialCategoryId ?? "uncategorized";
  const [requestedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const selectedCategoryId =
    requestedCategoryId &&
    (categories.some((category) => category.id === requestedCategoryId) ||
      (requestedCategoryId === "uncategorized" && hasUncategorizedProducts))
      ? requestedCategoryId
      : initialFilter;
  const selectedCategory = categories.find(
    (category) => category.id === selectedCategoryId,
  );
  const selectedRootId = selectedCategory?.parentId ?? selectedCategory?.id;
  const roots = categories.filter((category) => category.parentId === null);
  const children = categories.filter(
    (category) => category.parentId === selectedRootId,
  );
  const [query, setQuery] = useState("");
  const [keyword, setKeyword] = useState("");
  const [composing, setComposing] = useState(false);
  const normalizedQuery = query.trim();
  const activeKeyword = normalizedQuery ? keyword : "";
  const searchInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  useEffect(() => {
    if (composing) return;
    const timeout = window.setTimeout(() => setKeyword(normalizedQuery), 250);
    return () => window.clearTimeout(timeout);
  }, [composing, normalizedQuery]);
  const loadPage = useCallback(
    (page: number) =>
      listProductTemplatesPage({
        dataSource,
        connectBaseUrl,
        storeId: store.id,
        page,
        pageSize: initialPage.pageSize,
        keyword: activeKeyword,
        searchMode: "titleFullText",
        categoryFilterMode:
          selectedCategoryId === "uncategorized" ? "uncategorized" : "category",
        ...(selectedCategoryId === "uncategorized"
          ? {}
          : { categoryId: selectedCategoryId }),
      }),
    [
      activeKeyword,
      connectBaseUrl,
      dataSource,
      initialPage.pageSize,
      selectedCategoryId,
      store.id,
    ],
  );
  const queryIdentity = JSON.stringify([
    "mobile:shop-product-search",
    dataSource,
    connectBaseUrl,
    store.id,
    initialPage.pageSize,
    "titleFullText",
    activeKeyword,
    selectedCategoryId,
  ]);
  const hasCustomFilter = Boolean(
    normalizedQuery || selectedCategoryId !== initialFilter,
  );
  const search = useCachedResource({
    cacheKey: queryIdentity,
    staleTime: 30_000,
    refreshKey: initialPage,
    load: () =>
      activeKeyword || selectedCategoryId !== initialFilter
        ? loadPage(1)
        : Promise.resolve(initialPage),
  });
  const searchPending =
    Boolean(normalizedQuery) && (composing || normalizedQuery !== keyword);
  const searching =
    searchPending || (hasCustomFilter && !search.data && !search.error);
  const searchError = hasCustomFilter && !searching && Boolean(search.error);
  const resultPage = hasCustomFilter ? search.data : initialPage;
  const firstPage = useMemo<PageResult<ProductTemplate>>(
    () =>
      !searching && !searchError && resultPage
        ? resultPage
        : {
            items: [],
            currentPage: 1,
            pageSize: initialPage.pageSize,
            totalCount: 0,
            hasMore: false,
          },
    [initialPage.pageSize, resultPage, searching, searchError],
  );
  const {
    items: templates,
    loadingMore,
    loadMoreError,
    hasMore,
    totalCount: availableTotalCount,
    loadMore,
  } = useInfinitePage({
    initialPage: firstPage,
    loadPage,
    getKey: getTemplateKey,
    identity: JSON.stringify([queryIdentity, normalizedQuery, composing]),
  });
  const submittingRef = useRef(false);
  const [items, setItems] = useState<ErrandCartItem[]>(
    () => editInitialItems ?? [],
  );
  const [feeDrafts, setFeeDrafts] = useState<Record<string, string>>(() =>
    (editInitialItems ?? []).reduce<Record<string, string>>((drafts, item) => {
      drafts[item.template.id] = formatYuanInput(item.serviceFeePerUnitCents);
      return drafts;
    }, {}),
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] =
    useState<ProductTemplate | null>(null);
  const [templateDetailOpen, setTemplateDetailOpen] = useState(false);
  const [deadlineValue, setDeadlineValue] = useState(() => {
    if (editDeadline) {
      const parsed = new Date(editDeadline);
      if (!Number.isNaN(parsed.getTime()) && isValidErrandDeadline(parsed)) {
        return toDateTimeLocalValue(parsed);
      }
    }
    return toDateTimeLocalValue(getDefaultErrandDeadline());
  });
  const minimumDeadlineValue = toDateTimeLocalValue(getMinimumErrandDeadline());
  const [submitting, setSubmitting] = useState(false);
  const [storeEditOpen, setStoreEditOpen] = useState(false);
  const [savedStore, setSavedStore] = useState<Store | null>(null);
  const displayedStore = savedStore?.id === store.id ? savedStore : store;

  const cartByTemplateId = useMemo(
    () => new Map(items.map((item) => [item.template.id, item])),
    [items],
  );
  const cartTotal = useMemo(
    () =>
      calculateErrandCartTotal(
        items.map((item) => ({
          quantity: item.quantity,
          priceCents: item.template.priceCents,
          serviceFeeDraft:
            feeDrafts[item.template.id] ??
            formatYuanInput(item.serviceFeePerUnitCents),
        })),
      ),
    [feeDrafts, items],
  );
  const totalCount = cartTotal.quantity;
  const totalOriginAmountCents = cartTotal.productCents;
  const totalServiceFeeCents = cartTotal.serviceFeeCents;
  const estimatedTotalCents = cartTotal.totalCents;
  const hasInvalidServiceFee = totalServiceFeeCents === null;

  const addItem = (template: ProductTemplate) => {
    setFeeDrafts((currentDrafts) =>
      template.id in currentDrafts
        ? currentDrafts
        : { ...currentDrafts, [template.id]: "" },
    );
    setItems((currentItems) => {
      const existingItem = currentItems.find(
        (item) => item.template.id === template.id,
      );

      if (existingItem) {
        return currentItems.map((item) =>
          item.template.id === template.id
            ? { ...item, quantity: Math.min(item.quantity + 1, MAX_QUANTITY) }
            : item,
        );
      }

      return [
        ...currentItems,
        { template, quantity: 1, serviceFeePerUnitCents: 0 },
      ];
    });
  };

  const updateQuantity = (templateId: string, nextQuantity: number) => {
    if (nextQuantity <= 0) {
      setFeeDrafts((currentDrafts) => {
        const remainingDrafts = { ...currentDrafts };

        delete remainingDrafts[templateId];

        return remainingDrafts;
      });
    }

    setItems((currentItems) =>
      currentItems
        .map((item) =>
          item.template.id === templateId
            ? {
                ...item,
                quantity: Math.min(Math.max(nextQuantity, 0), MAX_QUANTITY),
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const updateServiceFeeDraft = (templateId: string, yuanValue: string) => {
    if (!MONEY_DRAFT_PATTERN.test(yuanValue)) {
      return;
    }

    setFeeDrafts((currentDrafts) => ({
      ...currentDrafts,
      [templateId]: yuanValue,
    }));
  };

  const normalizeServiceFee = (templateId: string, yuanValue: string) => {
    const nextCents = parseServiceFeeDraft(yuanValue);
    if (nextCents === null) return;

    setItems((currentItems) =>
      currentItems.map((item) =>
        item.template.id === templateId
          ? { ...item, serviceFeePerUnitCents: nextCents }
          : item,
      ),
    );
    setFeeDrafts((currentDrafts) => ({
      ...currentDrafts,
      [templateId]: yuanValue === "" ? "" : formatYuanInput(nextCents),
    }));
  };

  const normalizeAllServiceFees = (): ErrandCartItem[] | null => {
    const normalizedItems: ErrandCartItem[] = [];
    for (const item of items) {
      const draft =
        feeDrafts[item.template.id] ??
        formatYuanInput(item.serviceFeePerUnitCents);
      const serviceFeePerUnitCents = parseServiceFeeDraft(draft);
      if (serviceFeePerUnitCents === null) return null;
      normalizedItems.push({
        ...item,
        serviceFeePerUnitCents,
      });
    }
    const normalizedDrafts = normalizedItems.reduce<Record<string, string>>(
      (drafts, item) => {
        const draft =
          feeDrafts[item.template.id] ??
          formatYuanInput(item.serviceFeePerUnitCents);

        drafts[item.template.id] =
          draft === "" ? "" : formatYuanInput(item.serviceFeePerUnitCents);

        return drafts;
      },
      {},
    );

    setItems(normalizedItems);
    setFeeDrafts(normalizedDrafts);

    return normalizedItems;
  };

  const submitDemand = async () => {
    if (submittingRef.current) {
      return;
    }

    if (items.length === 0) {
      toast.error("跑腿清单不能为空");
      return;
    }

    const normalizedItems = normalizeAllServiceFees();
    if (normalizedItems === null) {
      toast.error("跑腿费应为不超过 21474836.47 元的两位小数");
      return;
    }
    const deadline = new Date(deadlineValue);

    if (Number.isNaN(deadline.getTime()) || !isValidErrandDeadline(deadline)) {
      toast.error("期望送达时间至少需要在 2 小时后");
      return;
    }

    const serviceOptions: ServiceOptions = { dataSource, connectBaseUrl };

    if (!(await ensureAgreement(() => setCartOpen(false)))) {
      return;
    }
    if (submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    const demandItems = normalizedItems.map((item) => ({
      productTemplateId: item.template.id,
      quantity: item.quantity,
      serviceFeePerUnitCents: item.serviceFeePerUnitCents,
      updatedAt: item.template.updatedAt,
    }));
    try {
      if (editDemandId) {
        await updateErrandDemand(
          {
            errandDemandId: editDemandId,
            lifecycleRound: editLifecycleRound,
            storeId: store.id,
            deadline: deadline.toISOString(),
            items: demandItems,
            updatedAt: editUpdatedAt,
          },
          serviceOptions,
        );
        toast.success("跑腿需求已更新");
      } else {
        await createErrandDemand(
          {
            storeId: store.id,
            deadline: deadline.toISOString(),
            items: demandItems,
          },
          serviceOptions,
        );
        toast.success("跑腿需求已发起");
      }
      setItems([]);
      setFeeDrafts({});
      setCartOpen(false);
      await waitForDrawerHistoryCleanup();
      router.push("/orders?type=errand&view=participant");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "跑腿需求提交失败，请稍后再试",
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const hasCategoryRail = roots.length > 0 || hasUncategorizedProducts;

  return (
    <div className="flex flex-1 flex-col">
      <section className="flex items-center gap-3 pt-3 pb-1">
        <ManagedImage
          src={displayedStore.logoUrl}
          alt={displayedStore.name}
          className="size-13 shrink-0 rounded-xl border border-border/60 bg-card shadow-2xs"
          sizes="52px"
          progressive={false}
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-6 tracking-tight">
            {displayedStore.name}
          </h1>
          {displayedStore.address ? (
            <p className="mt-0.5 flex items-center gap-1 text-xs leading-4 text-muted-foreground">
              <RiMapPinLine className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{displayedStore.address}</span>
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-touch"
          className="-mr-2 shrink-0 rounded-full text-muted-foreground"
          aria-label="编辑店铺"
          title="编辑店铺"
          disabled={submitting}
          onClick={() => setStoreEditOpen(true)}
        >
          <RiEditLine aria-hidden="true" />
        </Button>
      </section>

      <StoreEditDialog
        open={storeEditOpen}
        onOpenChange={setStoreEditOpen}
        storeId={store.id}
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        onSaved={setSavedStore}
      />

      <StickySearchBar bordered={hasCategoryRail}>
        <SearchInput
          ref={searchInputRef}
          aria-label="搜索店铺商品"
          placeholder="搜索本店商品"
          maxLength={200}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(event) => {
            setQuery(event.currentTarget.value);
            setComposing(false);
          }}
          onClear={() => {
            setQuery("");
            setKeyword("");
            setComposing(false);
            searchInputRef.current?.focus();
          }}
        />
      </StickySearchBar>

      <section
        className={cn(
          "flex flex-1",
          hasCategoryRail
            ? "-mx-4 -mb-6 items-stretch md:-mx-6"
            : "flex-col gap-3 pt-2 pb-4",
        )}
      >
        {hasCategoryRail ? (
          <div
            className="w-[84px] shrink-0 border-r bg-secondary/45"
            role="group"
            aria-label="一级商品分类"
          >
            <div className="sticky top-14 flex flex-col md:top-13">
              {roots.map((root) => {
                const active = selectedRootId === root.id;
                return (
                  <button
                    key={root.id}
                    type="button"
                    aria-pressed={active}
                    className={cn(
                      "relative flex min-h-12 w-full cursor-pointer items-center justify-center px-2 py-2.5 text-center text-xs leading-4 transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-background font-semibold text-primary before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-r before:bg-primary"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => {
                      if (selectedRootId === root.id) return;
                      const firstChild = categories.find(
                        (category) => category.parentId === root.id,
                      );
                      setSelectedCategoryId(firstChild?.id ?? root.id);
                    }}
                  >
                    <span className="line-clamp-2 break-words">
                      {root.name}
                    </span>
                  </button>
                );
              })}
              {hasUncategorizedProducts ? (
                <button
                  type="button"
                  aria-pressed={selectedCategoryId === "uncategorized"}
                  className={cn(
                    "relative flex min-h-12 w-full cursor-pointer items-center justify-center px-2 py-2.5 text-center text-xs leading-4 transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selectedCategoryId === "uncategorized"
                      ? "bg-background font-semibold text-primary before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-r before:bg-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  onClick={() => setSelectedCategoryId("uncategorized")}
                >
                  <span className="line-clamp-2">未分类</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-2.5",
            hasCategoryRail ? "px-3 pt-3 pb-6" : "",
          )}
        >
          {children.length > 0 ? (
            <div
              key={selectedRootId}
              className="app-scrollbar flex snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x"
              role="group"
              aria-label="二级商品分类"
            >
              {children.map((child) => (
                <Button
                  key={child.id}
                  type="button"
                  size="sm"
                  className="h-7 shrink-0 snap-start px-2.5 text-xs"
                  aria-pressed={selectedCategoryId === child.id}
                  variant={
                    selectedCategoryId === child.id ? "secondary" : "ghost"
                  }
                  onClick={() => setSelectedCategoryId(child.id)}
                >
                  {child.name}
                </Button>
              ))}
            </div>
          ) : null}

          {searchError ? (
            <LoadFailure
              title={normalizedQuery ? "商品搜索失败" : "分类商品加载失败"}
              description="请稍后重试"
              onRetry={() => void search.refresh()}
            />
          ) : searching ? (
            <TemplateLoadingSkeletons />
          ) : templates.length === 0 && !loadingMore && !hasMore ? (
            <Empty
              className="flex-1"
              illustration={
                <BrandIllustration
                  name={normalizedQuery ? "search-empty" : "template"}
                  size={84}
                />
              }
              title={
                normalizedQuery
                  ? "没有匹配的商品"
                  : hasCategoryRail
                    ? "该分类暂无商品"
                    : "该店铺暂无商品"
              }
              action={
                normalizedQuery ? (
                  <Button
                    size="touch"
                    variant="outline"
                    onClick={() => {
                      setQuery("");
                      setKeyword("");
                    }}
                  >
                    清空搜索
                  </Button>
                ) : undefined
              }
            />
          ) : templates.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {templates.map((template) => {
                const cartItem = cartByTemplateId.get(template.id);

                return (
                  <Card
                    key={template.id}
                    className="relative flex gap-2.5 p-2.5 transition-colors hover:border-primary/40 active:bg-accent/30 has-[[data-card-trigger]:focus-visible]:ring-3 has-[[data-card-trigger]:focus-visible]:ring-ring/50"
                  >
                    <ManagedImage
                      fit="contain"
                      src={template.mainImageUrl}
                      alt={template.title}
                      className="size-16 shrink-0 rounded-md"
                      sizes="64px"
                      progressive={false}
                    />

                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="min-w-0">
                        <h3 className="line-clamp-2 text-sm font-semibold leading-5">
                          <button
                            type="button"
                            data-card-trigger=""
                            disabled={submitting}
                            className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                            onClick={() => {
                              setSelectedTemplate(template);
                              setTemplateDetailOpen(true);
                            }}
                          >
                            {template.title}
                          </button>
                        </h3>
                        {template.description ? (
                          <p className="mt-0.5 line-clamp-1 text-xs leading-4 text-muted-foreground">
                            {template.description}
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold tabular-nums text-primary">
                          {formatPrice(template.priceCents)}
                        </p>

                        <div className="relative z-10">
                          {cartItem ? (
                            <QuantityControl
                              title={template.title}
                              quantity={cartItem.quantity}
                              disabled={submitting}
                              onDecrement={() =>
                                updateQuantity(
                                  template.id,
                                  cartItem.quantity - 1,
                                )
                              }
                              onIncrement={() =>
                                updateQuantity(
                                  template.id,
                                  cartItem.quantity + 1,
                                )
                              }
                            />
                          ) : (
                            <Button
                              type="button"
                              size="icon-touch"
                              className="size-8 min-h-8 min-w-8 rounded-full"
                              disabled={submitting}
                              aria-label={`将${template.title}加入跑腿清单`}
                              title="加入清单"
                              onClick={() => addItem(template)}
                            >
                              <RiAddLine aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : null}

          {!searching && !searchError ? (
            <InfiniteListStatus
              hasMore={hasMore}
              loading={loadingMore}
              error={loadMoreError}
              hasItems={availableTotalCount > 0}
              onLoadMore={() => void loadMore()}
              loadingFallback={<TemplateLoadingSkeletons />}
              endMessage={
                normalizedQuery
                  ? `已经到底，共 ${templates.length} 个匹配商品`
                  : `已经到底，共 ${templates.length} 个可选商品`
              }
              endMessageClassName="pt-4"
            />
          ) : null}
        </div>
      </section>

      {templates.length > 0 || totalCount > 0 ? (
        <MobileFixedFooter>
          <Button
            type="button"
            disabled={totalCount === 0}
            className="h-12 w-full justify-between px-3"
            onClick={() => setCartOpen(true)}
          >
            <span className="flex min-w-0 items-center gap-2">
              <RiShoppingCartLine className="size-5 shrink-0" />
              <span className="truncate">
                {totalCount > 0 ? `${totalCount} 件商品` : "跑腿清单"}
              </span>
            </span>
            <span className="shrink-0 text-right text-sm font-semibold tabular-nums">
              {estimatedTotalCents === null
                ? "金额待确认"
                : totalCount > 0
                  ? formatPrice(estimatedTotalCents)
                  : "请选择商品"}
            </span>
          </Button>
        </MobileFixedFooter>
      ) : null}

      <ResponsiveDialog
        open={templateDetailOpen}
        onOpenChange={(open) => {
          if (!open) setTemplateDetailOpen(false);
        }}
      >
        {selectedTemplate ? (
          <ResponsiveDialogContent className="max-h-[88dvh] overflow-clip px-4 pb-0 md:pb-4 sm:mx-auto sm:max-w-md">
            <ResponsiveDialogHeader className="px-0 text-left">
              <ResponsiveDialogTitle>
                {selectedTemplate.title}
              </ResponsiveDialogTitle>
              <ResponsiveDialogDescription className="sr-only">
                商品详情
              </ResponsiveDialogDescription>
            </ResponsiveDialogHeader>
            <div className="min-h-0 overflow-y-auto">
              <div className="flex flex-col gap-4 pb-2">
                <ManagedImage
                  preview
                  fit="contain"
                  src={selectedTemplate.mainImageUrl}
                  alt={selectedTemplate.title}
                  sizes="(max-width: 640px) calc(100vw - 32px), 608px"
                  className="h-[min(17.5rem,32dvh)] w-full shrink-0 rounded-lg"
                />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-2xl font-semibold text-primary">
                      {formatPrice(selectedTemplate.priceCents)}
                    </p>
                  </div>
                </div>
                {selectedTemplate.description ? (
                  <InfoRow
                    label="商品规格"
                    value={selectedTemplate.description}
                  />
                ) : null}
              </div>
            </div>
            <ResponsiveDialogFooter>
              <Button
                type="button"
                disabled={!templateDetailOpen}
                onClick={() => {
                  addItem(selectedTemplate);
                  setTemplateDetailOpen(false);
                }}
              >
                <RiAddLine data-icon="inline-start" />
                加入清单
              </Button>
            </ResponsiveDialogFooter>
          </ResponsiveDialogContent>
        ) : null}
      </ResponsiveDialog>

      <ResponsiveDialog
        forceDrawer
        open={cartOpen}
        onOpenChange={(open) => {
          if (!submitting) setCartOpen(open);
        }}
      >
        <ResponsiveDialogContent className="max-h-[88dvh] overflow-clip px-4 pb-0 sm:mx-auto sm:max-w-lg">
          <ResponsiveDialogHeader className="px-0 text-left">
            <ResponsiveDialogTitle>跑腿清单</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              商品标价不是最终支付价格，结算以团长采购结果为准。
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {items.length === 0 ? (
              <Empty
                illustration={<BrandIllustration name="cart-empty" size={96} />}
                title="跑腿清单还没有商品"
              />
            ) : (
              <div className="flex flex-col gap-4 pb-2">
                <div className="flex flex-col divide-y rounded-lg border">
                  {items.map((item) => (
                    <div
                      key={item.template.id}
                      className="flex flex-col gap-3 p-3"
                    >
                      <div className="flex items-start gap-3">
                        <ManagedImage
                          fit="contain"
                          src={item.template.mainImageUrl}
                          alt={item.template.title}
                          className="size-14 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-medium leading-5">
                            {item.template.title}
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {formatPrice(item.template.priceCents)} / 件
                          </p>
                        </div>
                        <QuantityControl
                          title={item.template.title}
                          quantity={item.quantity}
                          disabled={submitting}
                          onDecrement={() =>
                            updateQuantity(item.template.id, item.quantity - 1)
                          }
                          onIncrement={() =>
                            updateQuantity(item.template.id, item.quantity + 1)
                          }
                        />
                      </div>
                      <label className="flex flex-col gap-1.5 text-sm font-medium">
                        跑腿费/件
                        <InputGroup>
                          <InputGroupAddon>
                            <InputGroupText>¥</InputGroupText>
                          </InputGroupAddon>
                          <InputGroupInput
                            disabled={submitting}
                            type="text"
                            inputMode="decimal"
                            value={
                              feeDrafts[item.template.id] ??
                              formatYuanInput(item.serviceFeePerUnitCents)
                            }
                            aria-label={`${item.template.title}跑腿费每件`}
                            onChange={(event) =>
                              updateServiceFeeDraft(
                                item.template.id,
                                event.target.value,
                              )
                            }
                            onBlur={(event) =>
                              normalizeServiceFee(
                                item.template.id,
                                event.target.value,
                              )
                            }
                          />
                        </InputGroup>
                        {parseServiceFeeDraft(
                          feeDrafts[item.template.id] ??
                            formatYuanInput(item.serviceFeePerUnitCents),
                        ) === null ? (
                          <span className="text-xs font-normal text-destructive">
                            金额过高，请输入不超过两位小数的有效金额
                          </span>
                        ) : null}
                      </label>
                    </div>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  期望送达时间
                  <Input
                    type="datetime-local"
                    disabled={submitting}
                    min={minimumDeadlineValue}
                    value={deadlineValue}
                    onChange={(event) => setDeadlineValue(event.target.value)}
                  />
                </label>

                <div className="rounded-lg border bg-secondary/60 p-3 text-sm">
                  <TotalRow
                    label="商品标价合计"
                    value={formatPrice(totalOriginAmountCents)}
                  />
                  <TotalRow
                    label="跑腿费合计"
                    value={
                      totalServiceFeeCents === null
                        ? "待确认"
                        : formatPrice(totalServiceFeeCents)
                    }
                  />
                  <TotalRow
                    label="预估合计"
                    value={
                      estimatedTotalCents === null
                        ? "金额待确认"
                        : formatPrice(estimatedTotalCents)
                    }
                    strong
                  />
                </div>
              </div>
            )}
          </div>

          <ResponsiveDialogFooter className="mt-4 border-t">
            <Button
              type="button"
              disabled={
                items.length === 0 || hasInvalidServiceFee || submitting
              }
              onClick={() => {
                void submitDemand();
              }}
            >
              {submitting
                ? "正在提交"
                : editDemandId
                  ? "保存需求修改"
                  : "确认发起跑腿需求"}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </div>
  );
}

function TemplateLoadingSkeletons() {
  return (
    <div
      className="grid grid-cols-1 gap-2.5 md:grid-cols-2"
      role="status"
      aria-label="正在加载更多可选商品"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index} className="flex gap-2.5 p-2.5" aria-hidden="true">
          <Skeleton className="size-16 shrink-0 rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-full" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="size-7 rounded-full" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function getTemplateKey(template: ProductTemplate) {
  return template.id;
}

function QuantityControl({
  title,
  quantity,
  disabled,
  onDecrement,
  onIncrement,
}: {
  title: string;
  quantity: number;
  disabled: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
}) {
  return (
    <QuantityStepper
      className="shrink-0"
      label={`${title}数量`}
      value={quantity}
      disabled={disabled}
      min={0}
      max={MAX_QUANTITY}
      onValueChange={(next) => {
        if (next < quantity) onDecrement();
        if (next > quantity) onIncrement();
      }}
    />
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium">{value}</span>
    </div>
  );
}

function TotalRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={`tabular-nums ${strong ? "text-base font-semibold" : "font-medium"}`}
      >
        {value}
      </span>
    </div>
  );
}

function formatYuanInput(cents: number): string {
  if (cents === 0) {
    return "0";
  }

  return (cents / 100).toFixed(2);
}

function parseServiceFeeDraft(value: string): number | null {
  return value === "" ? 0 : parseYuanToCents(value);
}
