import { SellerGoodsManager } from "@/components/seller-goods-manager";
import { desktopAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";

export default function SellerGoodsPage() {
  return (
    <SellerGoodsManager
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
      authRequired={getServerAuthMode() === "required"}
    />
  );
}
