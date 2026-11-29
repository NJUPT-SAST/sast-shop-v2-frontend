import { Skeleton } from "@workspace/ui/components/skeleton";

export default function CollectingPaymentLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="正在加载支付核对">
      <div
        className="flex flex-wrap items-end justify-between gap-4 border-b pb-5"
        aria-hidden="true"
      >
        <div className="space-y-2">
          <Skeleton className="h-8 w-28 rounded-md" />
          <div className="flex flex-wrap items-baseline gap-3">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        <Skeleton className="h-9 w-28 rounded-md" />
      </div>
      <section className="space-y-3" aria-hidden="true">
        <div className="flex items-baseline gap-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-4 w-10" />
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="rounded-lg border bg-card">
              <div className="flex items-start justify-between gap-4 p-5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Skeleton className="size-10 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-2/5" />
                    <Skeleton className="h-3.5 w-1/2" />
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Skeleton className="h-5 w-14 rounded-md" />
                  <Skeleton className="h-6 w-16" />
                  <Skeleton className="h-6 w-16 rounded-md" />
                </div>
              </div>
              <div className="border-t p-3">
                <Skeleton className="h-9 w-full rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
