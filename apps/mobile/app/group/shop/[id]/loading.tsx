import { Skeleton } from "@workspace/ui/components/skeleton";

import { MobileFixedFooter } from "@/components/mobile-fixed-footer";

export default function GroupShopLoading() {
  return (
    <div
      className="flex flex-1 flex-col"
      role="status"
      aria-label="店铺商品加载中"
    >
      <section aria-hidden="true" className="flex items-center gap-3 pt-3 pb-1">
        <Skeleton className="size-13 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="h-3.5 w-3/5" />
        </div>
        <Skeleton className="size-9 shrink-0 rounded-full" />
      </section>

      <div
        aria-hidden="true"
        className="-mx-4 border-b border-border/70 bg-background/92 px-4 py-2 md:-mx-6 md:px-6"
      >
        <Skeleton className="h-10 w-full rounded-full md:h-9" />
      </div>

      <section
        aria-hidden="true"
        className="-mx-4 -mb-6 flex flex-1 items-stretch md:-mx-6"
      >
        <div className="flex w-[84px] shrink-0 flex-col border-r bg-secondary/45 py-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex min-h-12 items-center justify-center px-3"
            >
              <Skeleton className="h-3.5 w-10" />
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-3 pt-3 pb-6">
          <div className="flex gap-1.5">
            <Skeleton className="h-9 w-16 rounded-full" />
            <Skeleton className="h-9 w-14 rounded-full" />
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="flex gap-2.5 rounded-lg border bg-card p-2.5"
              >
                <Skeleton className="size-16 shrink-0 rounded-md" />
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Skeleton className="h-4 w-12" />
                    <Skeleton className="size-8 rounded-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <MobileFixedFooter>
        <Skeleton aria-hidden="true" className="h-11 w-full rounded-lg" />
      </MobileFixedFooter>
    </div>
  );
}
