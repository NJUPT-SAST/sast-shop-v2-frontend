"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation"; //提交成功后跳转到订单跑腿页
import {
  //Remix Icon 图标
  RiAddLine, //加号
  RiArrowLeftLine, //返回箭头
  RiBarcodeLine,
  RiEditLine,
  RiErrorWarningLine,
  RiShoppingBag3Line, //购物袋
  RiShoppingCartLine, //购物车图标
} from "@remixicon/react";
import {
  createErrandDemand,
  listProductTemplatesPage, //分页拉取店铺商品模板（左侧商品列表
  updateErrandDemand,
  type DataSource, // 多环境区分表示，内部接口通用参数
  type PageResult, // 分页接口标准返回结构
  type ProductTemplate,
  type ProductCategory,
  type Store,
} from "@sast-shop/api";
import {
  buildProductCategorySections,
  formatPrice,
  getDefaultErrandDeadline,
  getMinimumErrandDeadline,
  isValidErrandDeadline,
  parseYuanToCents,
  sortProductCategories,
  toDateTimeLocalValue,
  UNCATEGORIZED_PRODUCT_CATEGORY_KEY,
} from "@sast-shop/domain";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { StoreEditDialog } from "./store-edit-dialog";
// 展示商品列表，订单摘要，价格汇总面板
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
// 创建确认弹窗，详情弹窗，提示弹窗
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Empty } from "@workspace/ui/components/empty";
import { SearchInput } from "@workspace/ui/components/search-input";
import { InfiniteListStatus } from "@workspace/ui/components/infinite-list-status";
import { LoadFailure } from "@workspace/ui/components/load-failure";
import { Field, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { QuantityStepper } from "@workspace/ui/components/quantity-stepper";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group";
import { toast } from "sonner";
import { useCategoryProductFeed } from "@workspace/ui/hooks/use-category-product-feed";
import {
  scrollItemIntoVerticalRail,
  scrollTabIntoHorizontalView,
  useCategoryScrollSpy,
} from "@workspace/ui/hooks/use-category-scroll-spy";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { cn } from "@workspace/ui/lib/utils";

import { ManagedImage } from "@/components/managed-image";
import { useTransactionAgreement } from "./transaction-agreement-provider";

type CartItem = {
  template: ProductTemplate;
  quantity: number;
  serviceFeePerUnitCents: number;
};

const MAX_QUANTITY = 20;
const moneyPattern = /^\d*(?:\.\d{0,2})?$/;

export function ErrandShop({
  dataSource,
  connectBaseUrl,
  store,
  initialPage,
  categories = [],
  initialCategoryId = null,
  hasUncategorizedProducts = false,
  error,
  editDemandId,
  editUpdatedAt,
  editLifecycleRound,
  editInitialItems,
  editDeadline,
}: {
  dataSource: DataSource;
  connectBaseUrl?: string;
  store: Store | null;
  initialPage: PageResult<ProductTemplate>;
  categories?: ProductCategory[];
  initialCategoryId?: string | null;
  hasUncategorizedProducts?: boolean;
  error: string | null;
  editDemandId?: string | null;
  editUpdatedAt?: string | null;
  editLifecycleRound?: string;
  editInitialItems?: CartItem[] | null;
  editDeadline?: string | null;
}) {
  const orderedCategories = useMemo(
    () => sortProductCategories(categories),
    [categories],
  );
  const categorySections = useMemo(
    () =>
      buildProductCategorySections(orderedCategories, hasUncategorizedProducts),
    [hasUncategorizedProducts, orderedCategories],
  );
  const sectionDescriptorByKey = useMemo(
    () => new Map(categorySections.map((section) => [section.key, section])),
    [categorySections],
  );
  const orderedCategoryKeys = useMemo(
    () => categorySections.map((section) => section.key),
    [categorySections],
  );
  const roots = useMemo(
    () => orderedCategories.filter((category) => category.parentId === null),
    [orderedCategories],
  );
  const hasSubcategoriesInStore = useMemo(
    () => orderedCategories.some((category) => category.parentId !== null),
    [orderedCategories],
  );
  const initialFilter =
    initialCategoryId ??
    categorySections[0]?.key ??
    UNCATEGORIZED_PRODUCT_CATEGORY_KEY;
  const [requestedCategoryId, setRequestedCategoryId] = useState<string | null>(
    null,
  );
  const anchorCategoryKey =
    requestedCategoryId &&
    (orderedCategories.some(
      (category) => category.id === requestedCategoryId,
    ) ||
      (requestedCategoryId === UNCATEGORIZED_PRODUCT_CATEGORY_KEY &&
        hasUncategorizedProducts))
      ? requestedCategoryId
      : initialFilter;
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const [draftKeyword, setDraftKeyword] = useState("");
  const [submittedKeyword, setSubmittedKeyword] = useState("");
  const composingRef = useRef(false);
  const rootWrapperRef = useRef<HTMLDivElement>(null);
  const storeHeaderRef = useRef<HTMLElement>(null);
  const stickySubBarRef = useRef<HTMLDivElement>(null);
  const subTabListRef = useRef<HTMLDivElement>(null);
  const rootNavRef = useRef<HTMLElement>(null);
  const loadCategoryPage = useCallback(
    (categoryKey: string, page: number) => {
      if (!store) return Promise.resolve(initialPage);
      return listProductTemplatesPage({
        dataSource,
        connectBaseUrl,
        storeId: store.id,
        page,
        pageSize: initialPage.pageSize,
        keyword: submittedKeyword,
        searchMode: "titleFullText",
        categoryFilterMode:
          categoryKey === UNCATEGORIZED_PRODUCT_CATEGORY_KEY
            ? "uncategorized"
            : "category",
        ...(categoryKey === UNCATEGORIZED_PRODUCT_CATEGORY_KEY
          ? {}
          : { categoryId: categoryKey }),
      });
    },
    [connectBaseUrl, dataSource, initialPage, store, submittedKeyword],
  );
  const queryIdentity = JSON.stringify([
    "desktop:shop-product-search",
    dataSource,
    connectBaseUrl,
    store?.id,
    initialPage.pageSize,
    "titleFullText",
    submittedKeyword,
    anchorCategoryKey,
  ]);
  const hasCustomFilter = Boolean(
    submittedKeyword || anchorCategoryKey !== initialFilter,
  );
  const search = useCachedResource({
    cacheKey: queryIdentity,
    staleTime: 30_000,
    refreshKey: initialPage,
    load: () =>
      store && hasCustomFilter
        ? loadCategoryPage(anchorCategoryKey, 1)
        : Promise.resolve(initialPage),
  });
  const searchError = hasCustomFilter && Boolean(search.error);
  const searching = hasCustomFilter && !search.data && !search.error;
  const resultPage = hasCustomFilter ? search.data : initialPage;
  const firstPage = useMemo<PageResult<ProductTemplate>>(
    () =>
      resultPage ?? {
        items: [],
        currentPage: 1,
        pageSize: initialPage.pageSize,
        totalCount: 0,
        hasMore: false,
      },
    [initialPage.pageSize, resultPage],
  );
  const canAutoAdvanceCategories =
    !submittedKeyword &&
    !searching &&
    !searchError &&
    orderedCategoryKeys.length > 1;
  const {
    sections,
    loadedPages,
    loadingMore,
    loadMoreError,
    hasMore,
    totalLoadedCount,
    loadMore,
  } = useCategoryProductFeed({
    anchorCategoryKey,
    orderedCategoryKeys,
    initialPage: firstPage,
    loadCategoryPage,
    getKey: getTemplateKey,
    identity: JSON.stringify([queryIdentity, canAutoAdvanceCategories]),
    enableAutoAdvance: canAutoAdvanceCategories,
  });
  const loadedSectionKeys = useMemo(
    () => sections.map((section) => section.categoryKey),
    [sections],
  );
  const getStickyOffset = useCallback(
    () =>
      (storeHeaderRef.current?.getBoundingClientRect().height || 100) +
      (stickySubBarRef.current?.getBoundingClientRect().height ?? 0),
    [],
  );
  const {
    activeCategoryKey,
    listContainerRef,
    registerSection,
    scrollToLoadedSection,
    scrollToListTop,
  } = useCategoryScrollSpy({
    anchorCategoryKey,
    sectionKeys: loadedSectionKeys,
    enabled: canAutoAdvanceCategories,
    hasMore,
    getStickyOffset,
  });
  const activeSectionDescriptor = sectionDescriptorByKey.get(activeCategoryKey);
  const activeCategory = orderedCategories.find(
    (category) => category.id === activeCategoryKey,
  );
  const activeRootId =
    activeSectionDescriptor?.rootId ??
    activeCategory?.parentId ??
    activeCategory?.id ??
    null;
  const activeChildren = useMemo(
    () =>
      activeRootId
        ? orderedCategories.filter(
            (category) => category.parentId === activeRootId,
          )
        : [],
    [activeRootId, orderedCategories],
  );
  const categoryName =
    activeSectionDescriptor?.name ??
    activeCategory?.name ??
    (hasUncategorizedProducts ? "未分类" : undefined);

  useEffect(() => {
    const header = storeHeaderRef.current;
    const wrapper = rootWrapperRef.current;
    if (!header || !wrapper) return;
    const syncHeaderOffset = () => {
      if (header.offsetHeight > 0) {
        wrapper.style.setProperty(
          "--errand-header-offset",
          `${header.offsetHeight}px`,
        );
      }
    };
    syncHeaderOffset();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(syncHeaderOffset);
    observer.observe(header);
    return () => observer.disconnect();
  }, [store?.id]);

  useEffect(() => {
    const tabList = subTabListRef.current;
    if (!tabList || activeChildren.length === 0) return;
    const activeButton = tabList.querySelector<HTMLElement>(
      `[data-category-tab="${activeCategoryKey}"]`,
    );
    scrollTabIntoHorizontalView(tabList, activeButton);
  }, [activeCategoryKey, activeChildren.length, activeRootId]);

  useEffect(() => {
    const nav = rootNavRef.current;
    if (!nav) return;
    const activeKey = activeRootId ?? UNCATEGORIZED_PRODUCT_CATEGORY_KEY;
    const activeButton = nav.querySelector<HTMLElement>(
      `[data-root-tab="${activeKey}"]`,
    );
    scrollItemIntoVerticalRail(nav, activeButton);
  }, [activeRootId]);

  const selectCategory = useCallback(
    (nextCategoryKey: string) => {
      if (canAutoAdvanceCategories && scrollToLoadedSection(nextCategoryKey)) {
        return;
      }
      setRequestedCategoryId(nextCategoryKey);
      scrollToListTop();
    },
    [canAutoAdvanceCategories, scrollToListTop, scrollToLoadedSection],
  );
  const submittingRef = useRef(false); //ref存储提交锁，防止用户多次点击提交
  const [items, setItems] = useState<CartItem[]>(editInitialItems ?? []);
  const [feeDrafts, setFeeDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      editInitialItems?.map((item) => [
        item.template.id,
        formatYuanInput(item.serviceFeePerUnitCents),
      ]) ?? [],
    ),
  );
  const [deadlineValue, setDeadlineValue] = useState(() =>
    toDateTimeLocalValue(
      editDeadline ? new Date(editDeadline) : getDefaultErrandDeadline(),
    ),
  );
  const minimumDeadlineValue = toDateTimeLocalValue(getMinimumErrandDeadline());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const submissionSucceededRef = useRef(false);
  const [storeEditOpen, setStoreEditOpen] = useState(false);
  const [savedStore, setSavedStore] = useState<Store | null>(null);
  const [selectedTemplate, setSelectedTemplate] =
    useState<ProductTemplate | null>(null);
  const [templateDetailOpen, setTemplateDetailOpen] = useState(false);

  const cartById = useMemo(
    () => new Map(items.map((item) => [item.template.id, item])),
    [items],
  );
  useEffect(() => {
    if (items.length === 0 && editDemandId == null) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (submissionSucceededRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [editDemandId, items.length]);
  const normalizedItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        serviceFeePerUnitCents:
          parseServiceFeeDraft(
            feeDrafts[item.template.id] ??
              formatYuanInput(item.serviceFeePerUnitCents),
          ) ?? 0,
      })),
    [feeDrafts, items],
  );
  const hasInvalidServiceFee = items.some(
    (item) =>
      parseServiceFeeDraft(
        feeDrafts[item.template.id] ??
          formatYuanInput(item.serviceFeePerUnitCents),
      ) === null,
  );
  const totalQuantity = normalizedItems.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  const goodsAmount = normalizedItems.reduce(
    (total, item) => total + item.template.priceCents * item.quantity,
    0,
  );
  const serviceFee = hasInvalidServiceFee
    ? null
    : normalizedItems.reduce(
        (total, item) => total + item.serviceFeePerUnitCents * item.quantity,
        0,
      );
  const estimatedTotal = serviceFee === null ? null : goodsAmount + serviceFee;

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composingRef.current) return;

    const keyword = draftKeyword.trim();
    if ([...keyword].length > 200) {
      toast.error("搜索关键词不能超过 200 个字符");
      return;
    }

    if (keyword && activeCategoryKey !== anchorCategoryKey) {
      setRequestedCategoryId(activeCategoryKey);
    }

    if (keyword && keyword === submittedKeyword) {
      void search.refresh();
    } else {
      setSubmittedKeyword(keyword);
    }
  }

  function clearSearch() {
    setDraftKeyword("");
    setSubmittedKeyword("");
  }
  if (error) {
    return (
      <LoadFailure
        variant="page"
        title="店铺商品加载失败"
        description={error}
        onRetry={() => router.refresh()}
        secondaryAction={
          <Button asChild variant="outline">
            <Link href="/group">返回团购</Link>
          </Button>
        }
      />
    );
  }

  if (!store) {
    return (
      <Empty
        icon={<RiShoppingBag3Line className="size-5" />}
        title="没有找到店铺"
        action={
          <Button asChild variant="outline">
            <Link href="/group">返回团购</Link>
          </Button>
        }
      />
    );
  }

  const storeId = store.id;
  const displayedStore = savedStore?.id === store.id ? savedStore : store;

  function updateQuantity(template: ProductTemplate, nextQuantity: number) {
    setItems((current) => {
      const exists = current.some((item) => item.template.id === template.id);
      if (!exists && nextQuantity > 0) {
        return [
          ...current,
          { template, quantity: 1, serviceFeePerUnitCents: 0 },
        ];
      }
      return current
        .map((item) =>
          item.template.id === template.id
            ? {
                ...item,
                quantity: Math.min(Math.max(nextQuantity, 0), MAX_QUANTITY),
              }
            : item,
        )
        .filter((item) => item.quantity > 0);
    });
    if (nextQuantity <= 0) {
      setFeeDrafts((current) => {
        const next = { ...current };
        delete next[template.id];
        return next;
      });
    }
  }

  function updateFeeDraft(templateId: string, value: string) {
    if (!moneyPattern.test(value)) return;
    setFeeDrafts((current) => ({ ...current, [templateId]: value }));
  }

  function openConfirmation() {
    if (items.length === 0) {
      toast.error("请先选择商品");
      return;
    }
    if (hasInvalidServiceFee) {
      toast.error("跑腿费应为不超过 21474836.47 元的两位小数");
      return;
    }
    const deadline = new Date(deadlineValue);
    if (Number.isNaN(deadline.getTime()) || !isValidErrandDeadline(deadline)) {
      toast.error("期望送达时间至少需要在 2 小时后");
      return;
    }
    setConfirmOpen(true);
  }

  async function submitDemand() {
    if (submittingRef.current || normalizedItems.length === 0) return;
    if (hasInvalidServiceFee) {
      toast.error("跑腿费应为不超过 21474836.47 元的两位小数");
      return;
    }
    const deadline = new Date(deadlineValue);
    if (Number.isNaN(deadline.getTime()) || !isValidErrandDeadline(deadline)) {
      toast.error("期望送达时间至少需要在 2 小时后");
      setConfirmOpen(false);
      return;
    }

    const demandItems = normalizedItems.map((item) => ({
      productTemplateId: item.template.id,
      quantity: item.quantity,
      serviceFeePerUnitCents: item.serviceFeePerUnitCents,
      updatedAt: item.template.updatedAt,
    }));
    if (editDemandId != null && !editUpdatedAt) {
      toast.error("该需求数据已过期，请回到订单列表重新进入修改");
      setConfirmOpen(false);
      return;
    }
    if (!(await ensureAgreement(() => setConfirmOpen(false)))) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (editDemandId != null) {
        await updateErrandDemand(
          {
            errandDemandId: editDemandId,
            lifecycleRound: editLifecycleRound,
            storeId,
            deadline: deadline.toISOString(),
            items: demandItems,
            updatedAt: editUpdatedAt,
          },
          { dataSource, connectBaseUrl },
        );
        toast.success("跑腿需求已更新");
      } else {
        await createErrandDemand(
          {
            storeId,
            deadline: deadline.toISOString(),
            items: demandItems,
          },
          { dataSource, connectBaseUrl },
        );
        toast.success("跑腿需求已发起");
      }
      setConfirmOpen(false);
      submissionSucceededRef.current = true;
      setItems([]);
      router.push("/orders?type=errand&view=participant");
    } catch (error) {
      setNeedsVerification(true);
      setConfirmOpen(false);
      toast.error(
        error instanceof Error ? error.message : "需求结果待核实，请查看订单",
      );
      setSubmitting(false);
    }
  }

  const hasCategoryRail = roots.length > 0 || hasUncategorizedProducts;
  const showStickySubBar =
    activeChildren.length > 0 ||
    (hasSubcategoriesInStore && !submittedKeyword && sections.length > 1);
  const showWholeListEmpty =
    !searchError &&
    !searching &&
    totalLoadedCount === 0 &&
    !loadingMore &&
    !hasMore;

  return (
    <div ref={rootWrapperRef} className="space-y-6">
      <section
        ref={storeHeaderRef}
        className="sticky top-0 z-30 -mt-6 space-y-2 border-b bg-background pt-4 pb-3"
      >
        <div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2.5 h-8 text-muted-foreground hover:text-foreground"
          >
            <Link
              href="/group"
              onClick={(event) => {
                if (items.length > 0 || editDemandId != null) {
                  event.preventDefault();
                  setLeaveConfirmOpen(true);
                }
              }}
            >
              <RiArrowLeftLine data-icon="inline-start" aria-hidden="true" />
              返回团购
            </Link>
          </Button>
        </div>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <ManagedImage
              src={displayedStore.logoUrl}
              alt={displayedStore.name}
              className="size-16 shrink-0 rounded-xl border"
            />
            <div className="min-w-0">
              <h1 className="truncate text-3xl font-semibold tracking-tight">
                {displayedStore.name}
              </h1>
              {displayedStore.address ? (
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                  {displayedStore.address}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="编辑店铺"
              title="编辑店铺"
              disabled={submitting}
              onClick={() => setStoreEditOpen(true)}
            >
              <RiEditLine aria-hidden="true" />
            </Button>
          </div>
        </div>
      </section>

      {needsVerification ? (
        <Alert role="status">
          <RiErrorWarningLine aria-hidden="true" />
          <AlertTitle>需求结果待核实</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>请查看跑腿订单后重新进入此页面。</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/orders?type=errand&view=participant">
                查看跑腿订单
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <StoreEditDialog
        open={storeEditOpen}
        onOpenChange={setStoreEditOpen}
        storeId={storeId}
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        onSaved={(nextStore) => {
          setSavedStore(nextStore);
          router.refresh();
        }}
      />

      <div className="grid min-w-0 gap-6 sm:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-[10rem_minmax(0,1fr)_21rem] xl:grid-cols-[11rem_minmax(0,1fr)_22rem]">
        <nav
          ref={rootNavRef}
          aria-label="一级商品分类"
          className="min-w-0 self-start rounded-xl border bg-card p-3 sm:sticky sm:top-[calc(var(--errand-header-offset,6.25rem)+1rem)] sm:max-h-[calc(100dvh-var(--errand-header-offset,6.25rem)-2rem)] sm:overflow-y-auto"
        >
          <h2 className="mb-2 px-2 text-sm font-semibold">商品分类</h2>
          <div className="flex flex-wrap gap-1 sm:flex-col">
            {roots.map((category) => (
              <Button
                key={category.id}
                type="button"
                size="sm"
                data-root-tab={category.id}
                aria-pressed={activeRootId === category.id}
                variant={activeRootId === category.id ? "secondary" : "ghost"}
                className={cn(
                  "h-auto min-h-9 justify-start whitespace-normal text-left",
                  activeRootId === category.id && "font-semibold text-primary",
                )}
                onClick={() => {
                  if (activeRootId === category.id) return;
                  const firstChild = orderedCategories.find(
                    (child) => child.parentId === category.id,
                  );
                  selectCategory(firstChild?.id ?? category.id);
                }}
              >
                {category.name}
              </Button>
            ))}
            {hasUncategorizedProducts ? (
              <Button
                type="button"
                size="sm"
                data-root-tab={UNCATEGORIZED_PRODUCT_CATEGORY_KEY}
                aria-pressed={
                  activeCategoryKey === UNCATEGORIZED_PRODUCT_CATEGORY_KEY
                }
                variant={
                  activeCategoryKey === UNCATEGORIZED_PRODUCT_CATEGORY_KEY
                    ? "secondary"
                    : "ghost"
                }
                className={cn(
                  "justify-start",
                  activeCategoryKey === UNCATEGORIZED_PRODUCT_CATEGORY_KEY &&
                    "font-semibold text-primary",
                )}
                onClick={() =>
                  selectCategory(UNCATEGORIZED_PRODUCT_CATEGORY_KEY)
                }
              >
                未分类
              </Button>
            ) : null}
            {roots.length === 0 && !hasUncategorizedProducts ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/group/templates?store=${storeId}&create=1`}>
                  创建分类
                </Link>
              </Button>
            ) : null}
          </div>
        </nav>
        <section className="@container min-w-0 space-y-4 [overflow-anchor:none]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="min-w-0 wrap-break-word text-xl font-semibold">
              {categoryName ?? "选择商品"}
            </h2>
            <form
              role="search"
              aria-label="店铺商品搜索"
              onSubmit={handleSearch}
              className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto"
            >
              <SearchInput
                containerClassName="min-w-0 flex-1 sm:w-64"
                aria-label="搜索商品名称"
                placeholder="搜索商品名称"
                value={draftKeyword}
                onChange={(event) => setDraftKeyword(event.target.value)}
                onClear={
                  draftKeyword || submittedKeyword ? clearSearch : undefined
                }
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (composingRef.current ||
                      event.nativeEvent.isComposing ||
                      event.nativeEvent.keyCode === 229)
                  ) {
                    event.preventDefault();
                  }
                }}
              />
              <Button type="submit" className="rounded-full">
                搜索
              </Button>
              {!draftKeyword && submittedKeyword ? (
                <Button type="button" variant="ghost" onClick={clearSearch}>
                  清空搜索
                </Button>
              ) : null}
            </form>
          </div>
          {showStickySubBar ? (
            <div
              ref={stickySubBarRef}
              className="sticky-subcategory-bar sticky top-[var(--errand-header-offset,6.25rem)] z-20 -mx-1 px-1"
            >
              <div
                data-translucent="background"
                className="sticky-subcategory-bar-inner -mx-1 border-b border-border/60 bg-background/95 px-1 py-2 backdrop-blur-md transition-[border-color,box-shadow]"
              >
                {activeChildren.length > 0 ? (
                  <div
                    key={activeRootId ?? "none"}
                    ref={subTabListRef}
                    className="flex snap-x snap-proximity flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
                    role="group"
                    aria-label="二级商品分类"
                  >
                    {activeChildren.map((child) => {
                      const active = activeCategoryKey === child.id;
                      return (
                        <Button
                          key={child.id}
                          type="button"
                          size="sm"
                          data-category-tab={child.id}
                          aria-pressed={active}
                          variant={active ? "secondary" : "ghost"}
                          className={cn(
                            "h-8 shrink-0 snap-start rounded-full border px-3 transition-colors",
                            active
                              ? "border-primary/35 bg-accent font-semibold text-primary hover:bg-accent"
                              : "border-transparent text-muted-foreground hover:text-foreground",
                          )}
                          onClick={() => selectCategory(child.id)}
                        >
                          {child.name}
                        </Button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex h-8 items-center gap-2 text-sm font-medium text-foreground">
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {activeSectionDescriptor?.name}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : null}
          <div ref={listContainerRef} className="space-y-4">
            {searchError ? (
              <LoadFailure
                title={submittedKeyword ? "商品搜索失败" : "分类商品加载失败"}
                description="请稍后重试"
                onRetry={() => void search.refresh()}
              />
            ) : searching ? (
              <div
                role="status"
                aria-label={
                  submittedKeyword ? "正在搜索商品" : "正在加载分类商品"
                }
              >
                <TemplateLoadingSkeletons />
              </div>
            ) : showWholeListEmpty ? (
              <Empty
                icon={<RiShoppingBag3Line className="size-5" />}
                title={
                  submittedKeyword
                    ? "没有匹配的商品"
                    : hasCategoryRail
                      ? "该分类暂无商品"
                      : "该店铺暂无商品"
                }
              />
            ) : (
              <div className="space-y-5">
                {sections.map((section, sectionIndex) => {
                  const descriptor = sectionDescriptorByKey.get(
                    section.categoryKey,
                  );
                  const prevDescriptor =
                    sectionIndex > 0
                      ? sectionDescriptorByKey.get(
                          sections[sectionIndex - 1]!.categoryKey,
                        )
                      : null;
                  const isNewRoot =
                    sectionIndex > 0 &&
                    descriptor?.rootId !== prevDescriptor?.rootId;
                  const showSectionHeading =
                    !submittedKeyword && hasCategoryRail && Boolean(descriptor);

                  return (
                    <div
                      key={section.categoryKey}
                      ref={registerSection(section.categoryKey)}
                      data-category-section={section.categoryKey}
                      className={cn(
                        "space-y-3",
                        sectionIndex > 0 && (isNewRoot ? "pt-2" : "pt-1"),
                      )}
                    >
                      {showSectionHeading && descriptor ? (
                        <h3
                          className={cn(
                            "min-w-0 truncate text-sm font-semibold",
                            isNewRoot
                              ? "text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {descriptor.isSubcategory &&
                          (sectionIndex === 0 || isNewRoot)
                            ? `${descriptor.rootName} · ${descriptor.name}`
                            : descriptor.name}
                        </h3>
                      ) : null}

                      {section.items.length > 0 ? (
                        <div className="grid min-w-0 gap-4 @2xl:grid-cols-2">
                          {section.items.map((template) => {
                            const cartItem = cartById.get(template.id);
                            return (
                              <Card
                                key={`${section.categoryKey}:${template.id}`}
                                className="relative min-w-0 overflow-hidden transition-colors hover:border-primary/40 has-[[data-card-trigger]:focus-visible]:ring-3 has-[[data-card-trigger]:focus-visible]:ring-ring/50"
                              >
                                <CardContent className="flex min-w-0 gap-4 p-4">
                                  <ManagedImage
                                    src={template.mainImageUrl}
                                    alt={template.title}
                                    fit="contain"
                                    className="size-24 shrink-0 rounded-lg border"
                                  />
                                  <div className="flex min-w-0 flex-1 flex-col">
                                    <h4 className="line-clamp-2 font-semibold">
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
                                    </h4>
                                    {template.description ? (
                                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                                        {template.description}
                                      </p>
                                    ) : null}
                                    <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
                                      <span className="font-semibold tabular-nums text-primary">
                                        {formatPrice(template.priceCents)}
                                      </span>
                                      <div className="relative z-10">
                                        {cartItem ? (
                                          <QuantityControl
                                            title={template.title}
                                            quantity={cartItem.quantity}
                                            disabled={submitting}
                                            onDecrement={() =>
                                              updateQuantity(
                                                template,
                                                cartItem.quantity - 1,
                                              )
                                            }
                                            onIncrement={() =>
                                              updateQuantity(
                                                template,
                                                cartItem.quantity + 1,
                                              )
                                            }
                                          />
                                        ) : (
                                          <Button
                                            type="button"
                                            size="sm"
                                            disabled={submitting}
                                            onClick={() =>
                                              updateQuantity(template, 1)
                                            }
                                          >
                                            <RiAddLine
                                              data-icon="inline-start"
                                              aria-hidden="true"
                                            />
                                            加入清单
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </CardContent>
                              </Card>
                            );
                          })}
                        </div>
                      ) : !section.hasMore ? (
                        <p className="rounded-lg border border-dashed border-border/70 bg-card/50 px-4 py-6 text-center text-sm text-muted-foreground">
                          该分类暂无商品
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            {!searchError && !searching ? (
              <InfiniteListStatus
                hasMore={hasMore}
                loading={loadingMore}
                error={loadMoreError}
                hasItems={totalLoadedCount > 0}
                showEndMessage={loadedPages > 1}
                onLoadMore={() => void loadMore()}
                loadingFallback={<TemplateLoadingSkeletons />}
              />
            ) : null}
          </div>
        </section>

        <aside
          aria-label="跑腿清单"
          className="min-w-0 sm:col-start-2 lg:col-start-3 lg:row-start-1"
        >
          <Card className="sticky top-[calc(var(--errand-header-offset,6.25rem)+1rem)] flex max-h-[calc(100dvh-var(--errand-header-offset,6.25rem)-2rem)] min-w-0 flex-col overflow-hidden">
            <CardHeader className="shrink-0 border-b">
              <CardTitle className="flex items-center gap-2">
                <RiShoppingCartLine className="size-5" aria-hidden="true" />
                跑腿清单
              </CardTitle>
              {items.length > 0 ? (
                <CardDescription className="tabular-nums">
                  {items.length} 种 · {totalQuantity} 件
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="min-h-0 flex-1 overflow-y-auto p-4">
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-8 text-sm text-muted-foreground">
                  <RiShoppingCartLine
                    aria-hidden="true"
                    className="mb-2 size-5 opacity-60"
                  />
                  <span>清单为空</span>
                </div>
              ) : (
                <div className="grid gap-4">
                  {items.map((item) => (
                    <div
                      key={item.template.id}
                      className="grid gap-3 rounded-lg border p-3"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {item.template.title}
                          </p>
                          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                            {formatPrice(item.template.priceCents)} / 件
                          </p>
                        </div>
                        <QuantityControl
                          title={item.template.title}
                          quantity={item.quantity}
                          disabled={submitting}
                          onDecrement={() =>
                            updateQuantity(item.template, item.quantity - 1)
                          }
                          onIncrement={() =>
                            updateQuantity(item.template, item.quantity + 1)
                          }
                        />
                      </div>
                      <Field>
                        <FieldLabel htmlFor={`fee-${item.template.id}`}>
                          单件跑腿费
                        </FieldLabel>
                        <InputGroup>
                          <InputGroupAddon>
                            <InputGroupText>¥</InputGroupText>
                          </InputGroupAddon>
                          <InputGroupInput
                            id={`fee-${item.template.id}`}
                            inputMode="decimal"
                            className="tabular-nums"
                            disabled={submitting}
                            value={
                              feeDrafts[item.template.id] ??
                              formatYuanInput(item.serviceFeePerUnitCents)
                            }
                            onChange={(event) =>
                              updateFeeDraft(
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
                          <p className="text-xs text-destructive">
                            金额过高，请输入不超过两位小数的有效金额
                          </p>
                        ) : null}
                      </Field>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            <div className="shrink-0 space-y-3 border-t bg-card p-4">
              <Field>
                <FieldLabel htmlFor="errand-deadline">期望送达时间</FieldLabel>
                <Input
                  id="errand-deadline"
                  type="datetime-local"
                  disabled={submitting}
                  min={minimumDeadlineValue}
                  value={deadlineValue}
                  onChange={(event) => setDeadlineValue(event.target.value)}
                />
              </Field>

              <div className="grid gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                <TotalRow label="商品标价" value={goodsAmount} />
                <TotalRow label="跑腿费" value={serviceFee} />
                <TotalRow label="预估合计" value={estimatedTotal} strong />
                <p className="border-t pt-2 text-xs text-muted-foreground">
                  实际金额以团长采购结果为准
                </p>
              </div>

              <Button
                type="button"
                className="w-full"
                disabled={
                  items.length === 0 ||
                  hasInvalidServiceFee ||
                  submitting ||
                  needsVerification
                }
                onClick={openConfirmation}
              >
                {editDemandId != null ? "确认更新需求" : "确认发起需求"}
              </Button>
            </div>
          </Card>
        </aside>
      </div>

      <Dialog
        open={templateDetailOpen}
        onOpenChange={(open) => {
          if (!open) setTemplateDetailOpen(false);
        }}
      >
        {selectedTemplate ? (
          <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-md">
            <DialogHeader className="shrink-0">
              <DialogTitle>{selectedTemplate.title}</DialogTitle>
              <DialogDescription className="sr-only">
                商品详情
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <div className="flex flex-col gap-4">
                <ManagedImage
                  preview
                  fit="contain"
                  src={selectedTemplate.mainImageUrl}
                  alt={selectedTemplate.title}
                  sizes="400px"
                  className="h-56 w-full rounded-lg border"
                />
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-2xl font-semibold tabular-nums text-primary">
                    {formatPrice(selectedTemplate.priceCents)}
                  </span>
                  {selectedTemplate.barcode ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
                      <RiBarcodeLine
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      {selectedTemplate.barcode}
                    </span>
                  ) : null}
                </div>
                {selectedTemplate.description ? (
                  <div className="rounded-lg bg-secondary/70 px-3 py-2.5 text-sm leading-relaxed text-foreground">
                    {selectedTemplate.description}
                  </div>
                ) : null}
              </div>
            </div>
            <DialogFooter className="shrink-0">
              {(() => {
                const detailCartItem = cartById.get(selectedTemplate.id);
                return detailCartItem ? (
                  <QuantityControl
                    title={selectedTemplate.title}
                    quantity={detailCartItem.quantity}
                    disabled={submitting}
                    onDecrement={() =>
                      updateQuantity(
                        selectedTemplate,
                        detailCartItem.quantity - 1,
                      )
                    }
                    onIncrement={() =>
                      updateQuantity(
                        selectedTemplate,
                        detailCartItem.quantity + 1,
                      )
                    }
                  />
                ) : (
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      updateQuantity(selectedTemplate, 1);
                      setTemplateDetailOpen(false);
                    }}
                  >
                    <RiAddLine data-icon="inline-start" aria-hidden="true" />
                    加入清单
                  </Button>
                );
              })()}
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!submitting) setConfirmOpen(open);
        }}
      >
        <DialogContent showCloseButton={!submitting}>
          <DialogHeader>
            <DialogTitle>
              {editDemandId != null
                ? "确认更新跑腿需求？"
                : "确认发起跑腿需求？"}
            </DialogTitle>
            <DialogDescription className="tabular-nums">
              {items.length} 种 · {totalQuantity} 件，
              {editDemandId != null
                ? "更新后原需求内容将被替换。"
                : "提交后将进入跑腿大厅。"}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 rounded-lg border bg-muted/30 p-4 text-sm">
            <TotalRow label="商品标价" value={goodsAmount} />
            <TotalRow label="跑腿费" value={serviceFee} />
            <TotalRow label="预估合计" value={estimatedTotal} strong />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              返回修改
            </Button>
            <Button
              type="button"
              disabled={submitting || needsVerification}
              onClick={submitDemand}
            >
              {submitting
                ? "正在提交…"
                : editDemandId != null
                  ? "更新需求"
                  : "发起需求"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>确定离开此页面？</DialogTitle>
            <DialogDescription>
              离开此页会丢失尚未提交的需求内容，确定离开吗？
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaveConfirmOpen(false)}
            >
              留在此页
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                submissionSucceededRef.current = true;
                setLeaveConfirmOpen(false);
                router.push("/group");
              }}
            >
              确认离开
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplateLoadingSkeletons() {
  return (
    <div
      className="grid min-w-0 gap-4 @2xl:grid-cols-2"
      aria-label="正在加载更多可选商品"
    >
      {Array.from({ length: 2 }, (_, index) => (
        <Card key={index} aria-hidden="true">
          <CardContent className="flex gap-4 p-4">
            <Skeleton className="size-24 shrink-0 rounded-lg" />
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-5 w-3/5" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-8 w-2/5" />
            </div>
          </CardContent>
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
  disabled = false,
  onDecrement,
  onIncrement,
}: {
  title: string;
  quantity: number;
  disabled?: boolean;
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

function TotalRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number | null;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={
          strong
            ? "font-semibold tabular-nums text-primary"
            : "font-medium tabular-nums"
        }
      >
        {value === null ? "金额待确认" : formatPrice(value)}
      </span>
    </div>
  );
}

function formatYuanInput(cents: number): string {
  return cents === 0 ? "0" : (cents / 100).toFixed(2);
}

function parseServiceFeeDraft(value: string): number | null {
  return value === "" ? 0 : parseYuanToCents(value);
}
