import { Skeleton } from "@workspace/ui/components/skeleton";

import { MobileFixedFooter } from "@/components/mobile-fixed-footer";

export default function CollectingPaymentLoading() {
  return (
    <div
      className="flex flex-1 flex-col gap-5 pt-4 pb-0"
      role="status"
      aria-label="支付核对加载中"
    >
      <section className="flex flex-col gap-1.5" aria-hidden="true">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-4 w-36" />
      </section>
      <section className="space-y-3" aria-hidden="true">
        <div className="flex items-baseline gap-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-4 w-12" />
        </div>
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-lg border bg-card"
          >
            <div className="flex items-center gap-3 p-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-5 w-16 rounded-md" />
            </div>
          </div>
        ))}
      </section>
      <MobileFixedFooter>
        <div className="flex-1 space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-28" />
        </div>
        <Skeleton aria-hidden="true" className="h-11 flex-1 rounded-lg" />
      </MobileFixedFooter>
    </div>
  );
}
