import {
  getBuyerErrandOrderDetail,
  getStore,
  listProductCategories,
  listProductTemplatesPage,
  ResourceNotFoundError,
  type BuyerErrandOrderProductItem,
  type PageResult,
  type ProductTemplate,
  type Store,
} from "@sast-shop/api";
import { notFound, redirect } from "next/navigation";

import { ErrandShop } from "@/components/errand-shop";
import { getDefaultProductCategoryId } from "@sast-shop/domain";
import { desktopAppConfig } from "@/lib/app-config";
import { parsePositiveInt64RouteId } from "@/lib/route-id";
import { getServerServiceOptions } from "@/lib/server-service-options";

export default async function GroupShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: rawId } = await params;
  const id = parsePositiveInt64RouteId(rawId);
  if (!id) notFound();
  const rawSearchParams = await searchParams;
  const editDemandId =
    typeof rawSearchParams.editDemandId === "string"
      ? parsePositiveInt64RouteId(rawSearchParams.editDemandId)
      : null;

  const options = await getServerServiceOptions();
  let store: Store | null = null;
  let categories: Awaited<
    ReturnType<typeof listProductCategories>
  >["categories"] = [];
  let hasUncategorizedProducts = false;
  let initialCategoryId: string | null = null;
  let templatePage: PageResult<ProductTemplate> = emptyTemplatePage(24);
  let error: string | null = null;
  let editLifecycleRound: string | undefined;
  let editUpdatedAt: string | null = null;
  let editInitialItems: EditItem[] | null = null;
  let editDeadline: string | null = null;

  let shouldRedirectNonOpenDemand = false;

  try {
    const [loadedStore, categoryList, demandDetail] = await Promise.all([
      getStore(id, options).catch((err) => {
        if (err instanceof ResourceNotFoundError) return null;
        throw err;
      }),
      listProductCategories(id, options),
      editDemandId != null
        ? getBuyerErrandOrderDetail(editDemandId, options).catch(() => null)
        : Promise.resolve(null),
    ]);
    store = loadedStore;
    if (demandDetail) {
      if (demandDetail.status !== "open") {
        shouldRedirectNonOpenDemand = true;
      } else {
        editUpdatedAt = demandDetail.updatedAt;
        editLifecycleRound = demandDetail.lifecycleRound;
        editInitialItems = demandDetail.productItems.map(mapEditItem);
        editDeadline = demandDetail.deadline;
      }
    }
    if (store && !shouldRedirectNonOpenDemand) {
      categories = categoryList.categories;
      hasUncategorizedProducts = categoryList.hasUncategorizedProducts;
      initialCategoryId = getDefaultProductCategoryId(categories);
      if (initialCategoryId || hasUncategorizedProducts) {
        templatePage = await listProductTemplatesPage({
          ...options,
          storeId: id,
          page: 1,
          pageSize: 24,
          ...(initialCategoryId
            ? { categoryFilterMode: "category", categoryId: initialCategoryId }
            : { categoryFilterMode: "uncategorized" }),
        });
      }
    }
  } catch {
    error = "店铺商品暂不可用，请稍后再试。";
  }

  if (shouldRedirectNonOpenDemand) {
    redirect("/orders?type=errand&view=participant");
  }

  if (!store && !error) notFound();

  return (
    <ErrandShop
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
      store={store}
      initialPage={templatePage}
      categories={categories}
      initialCategoryId={initialCategoryId}
      hasUncategorizedProducts={hasUncategorizedProducts}
      error={error}
      editDemandId={editDemandId}
      editUpdatedAt={editUpdatedAt}
      editLifecycleRound={editLifecycleRound}
      key={`${id}:${editDemandId ?? "new"}:${editLifecycleRound ?? "1"}`}
      editInitialItems={editInitialItems}
      editDeadline={editDeadline}
    />
  );
}

type EditItem = {
  template: ProductTemplate;
  quantity: number;
  serviceFeePerUnitCents: number;
};

function mapEditItem(item: BuyerErrandOrderProductItem): EditItem {
  return {
    template: item.productTemplate,
    quantity: item.requiredQuantity,
    serviceFeePerUnitCents: item.serviceFeePerUnitCents,
  };
}

function emptyTemplatePage(pageSize: number): PageResult<ProductTemplate> {
  return {
    items: [],
    currentPage: 1,
    pageSize,
    totalCount: 0,
    hasMore: false,
  };
}
