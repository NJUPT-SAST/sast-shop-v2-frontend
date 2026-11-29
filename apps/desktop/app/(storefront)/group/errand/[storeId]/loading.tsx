import { Skeleton } from "@workspace/ui/components/skeleton";

export default function ErrandDemandDetailLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="正在加载需求详情">
      <div className="space-y-2" aria-hidden="true">
        <Skeleton className="h-8 w-24 rounded-md" />
        <Skeleton className="h-9 w-44" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2" aria-hidden="true">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="min-w-0 rounded-lg border bg-card">
            <div className="flex items-start gap-4 p-5">
              <Skeleton className="size-20 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-5 w-12 rounded-md" />
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-6 w-20 rounded-md" />
                  <Skeleton className="h-6 w-24 rounded-md" />
                </div>
              </div>
            </div>
            <div className="space-y-2 border-t p-5">
              <Skeleton className="h-14 w-full rounded-lg" />
              <Skeleton className="h-14 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
      <div
        className="flex items-center justify-between gap-4 rounded-lg border bg-card p-4"
        aria-hidden="true"
      >
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-6 w-48" />
        </div>
        <Skeleton className="h-9 w-28 rounded-md" />
      </div>
    </div>
  );
}
