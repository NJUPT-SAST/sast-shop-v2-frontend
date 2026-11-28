import { PublishSpotForm } from "@/components/publish-spot-form";
import { desktopAppConfig } from "@/lib/app-config";

export default async function PublishSpotPage({
  searchParams,
}: {
  searchParams: Promise<{ barcode?: string }>;
}) {
  const { barcode } = await searchParams;
  return (
    <PublishSpotForm
      dataSource={desktopAppConfig.dataSource}
      connectBaseUrl={desktopAppConfig.connectBaseUrl}
      initialBarcode={barcode ?? ""}
    />
  );
}
