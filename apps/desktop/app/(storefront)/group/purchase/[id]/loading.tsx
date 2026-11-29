import { Skeleton } from "@workspace/ui/components/skeleton";

export default function PurchaseTaskLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="正在加载采购任务">
      <div
        className="flex flex-wrap items-end justify-between gap-4 border-b pb-5"
        aria-hidden="true"
      >
        <div className="space-y-2">
          <Skeleton className="h-8 w-28 rounded-md" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-6 w-16 rounded-md" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
      </div>
      <section className="space-y-3" aria-hidden="true">
        <div className="flex items-baseline gap-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-4 w-10" />
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg border bg-card p-3.5"
            >
              <Skeleton className="size-14 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3.5 w-1/2" />
              </div>
              <Skeleton className="h-8 w-20 shrink-0 rounded-md" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
