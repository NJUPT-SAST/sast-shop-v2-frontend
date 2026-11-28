import { SellerGoodsManager } from "@/components/seller-goods-manager";
import { mobileAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export default function SellerGoodsPage() {
  return (
    <SellerGoodsManager
      dataSource={mobileAppConfig.dataSource}
      connectBaseUrl={mobileAppConfig.connectBaseUrl}
      authRequired={getServerAuthMode() === "required"}
    />
  );
}
