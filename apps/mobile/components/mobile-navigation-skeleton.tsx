import ErrandDemandDetailLoading from "@/app/group/errand/[storeId]/loading";
import CollectingPaymentLoading from "@/app/group/purchase/[id]/payment/loading";
import PurchaseTaskLoading from "@/app/group/purchase/[id]/loading";
import GroupShopLoading from "@/app/group/shop/[id]/loading";
import BuyerErrandOrderLoading from "@/app/orders/errand/[id]/loading";
import SpotOrderLoading from "@/app/orders/spot/[id]/loading";

function normalizePathname(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

/**
 * Only server-fetched routes (whose `page.tsx` awaits backend RPCs before
 * streaming the route) should show a navigation-level route skeleton.
 * Client-fetched routes mount immediately and own their single-stage loading UI.
 */
export function hasMobileNavigationSkeleton(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return (
    /^\/group\/purchase\/[^/]+\/payment$/.test(path) ||
    /^\/group\/purchase\/[^/]+$/.test(path) ||
    /^\/group\/shop\/[^/]+$/.test(path) ||
    /^\/group\/errand\/[^/]+$/.test(path) ||
    /^\/orders\/spot\/[^/]+$/.test(path) ||
    /^\/orders\/errand\/[^/]+$/.test(path)
  );
}

export function MobileNavigationSkeleton({ pathname }: { pathname: string }) {
  const path = normalizePathname(pathname);

  if (/^\/group\/purchase\/[^/]+\/payment$/.test(path)) {
    return <CollectingPaymentLoading />;
  }
  if (/^\/group\/purchase\/[^/]+$/.test(path)) {
    return <PurchaseTaskLoading />;
  }
  if (/^\/group\/shop\/[^/]+$/.test(path)) {
    return <GroupShopLoading />;
  }
  if (/^\/group\/errand\/[^/]+$/.test(path)) {
    return <ErrandDemandDetailLoading />;
  }
  if (/^\/orders\/spot\/[^/]+$/.test(path)) {
    return <SpotOrderLoading />;
  }
  if (/^\/orders\/errand\/[^/]+$/.test(path)) {
    return <BuyerErrandOrderLoading />;
  }

  return null;
}
