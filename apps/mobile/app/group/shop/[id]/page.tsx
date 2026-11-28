import {
  getBuyerErrandOrderDetail,
  listProductCategories,
  listProductTemplatesPage,
  listStores,
  type BuyerErrandOrderProductItem,
  type ProductTemplate,
} from "@sast-shop/api";
import { getDefaultProductCategoryId } from "@sast-shop/domain";
import { notFound, redirect } from "next/navigation";

import { ErrandShop } from "@/components/errand-shop";
import { mobileAppConfig } from "@/lib/app-config";
import { isValidRouteId } from "@/lib/route-id";
import { getServerServiceOptions } from "@/lib/server-service-options";

type GroupShopPageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function GroupShopPage({
  params,
  searchParams,
}: GroupShopPageProps) {
  const { id } = await params;
  if (!isValidRouteId(id)) notFound();
  const rawSearchParams = await searchParams;
  const rawEditDemandId =
    typeof rawSearchParams.editDemandId === "string"
      ? rawSearchParams.editDemandId.trim()
      : "";
  const editDemandId =
    rawEditDemandId && isValidRouteId(rawEditDemandId) ? rawEditDemandId : null;
  const options = await getServerServiceOptions();
  const stores = await listStores(options);
  const store = stores.find((candidate) => candidate.id === id);
  if (!store) notFound();
  const categoryList = await listProductCategories(id, options);
  const initialCategoryId = getDefaultProductCategoryId(
    categoryList.categories,
  );
  const pageSize = 20;
  const templatePage =
    initialCategoryId || categoryList.hasUncategorizedProducts
      ? await listProductTemplatesPage({
          ...options,
          storeId: id,
          page: 1,
          pageSize,
          ...(initialCategoryId
            ? { categoryFilterMode: "category", categoryId: initialCategoryId }
            : { categoryFilterMode: "uncategorized" }),
        })
      : { items: [], currentPage: 1, pageSize, totalCount: 0, hasMore: false };

  let editLifecycleRound: string | undefined;
  let editUpdatedAt: string | null = null;
  let editInitialItems: EditItem[] | null = null;
  let editDeadline: string | null = null;

  if (editDemandId) {
    try {
      const detail = await getBuyerErrandOrderDetail(editDemandId, options);
      if (detail.status !== "open") {
        redirect("/orders?type=errand&view=participant");
      }
      editUpdatedAt = detail.updatedAt;
      editLifecycleRound = detail.lifecycleRound;
      editInitialItems = detail.productItems.map(mapEditItem);
      editDeadline = detail.deadline;
    } catch {
      // Allow entering; backend enforces open-state and version checks on submit.
    }
  }

  return (
    <ErrandShop
      key={`${id}:${editDemandId ?? "new"}:${editLifecycleRound ?? "1"}`}
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
      store={store}
      initialPage={templatePage}
      categories={categoryList.categories}
      initialCategoryId={initialCategoryId}
      hasUncategorizedProducts={categoryList.hasUncategorizedProducts}
      editDemandId={editDemandId}
      editUpdatedAt={editUpdatedAt}
      editLifecycleRound={editLifecycleRound}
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
