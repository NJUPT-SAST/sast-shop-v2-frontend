import { Skeleton } from "@workspace/ui/components/skeleton";

export default function ProfileLoading() {
  return (
    <div
      className="flex flex-col gap-6"
      role="status"
      aria-label="正在加载个人中心"
    >
      <div
        className="flex items-center justify-between gap-6"
        aria-hidden="true"
      >
        <Skeleton className="h-9 w-20" />
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <Skeleton className="h-5 w-24" />
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2" aria-hidden="true">
        <div className="flex flex-col gap-5">
          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
            <div className="mt-4 space-y-3">
              {Array.from({ length: 2 }, (_, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3.5"
                >
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/5" />
                    <Skeleton className="h-3.5 w-3/4" />
                  </div>
                  <Skeleton className="size-7 shrink-0 rounded-md" />
                </div>
              ))}
            </div>
          </section>

          <section className="flex items-center gap-3.5 rounded-xl border bg-card p-4">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3.5 w-44" />
            </div>
            <Skeleton className="size-4 shrink-0" />
          </section>
        </div>

        <div className="flex flex-col gap-5">
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <Skeleton className="h-5 w-24" />
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-28 rounded-md" />
            </div>
            <div className="space-y-2.5">
              {Array.from({ length: 2 }, (_, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-8 shrink-0 rounded-lg" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3.5 w-32" />
                    </div>
                  </div>
                  <Skeleton className="h-8 w-16 rounded-md" />
                </div>
              ))}
            </div>
          </section>

          <section className="divide-y rounded-xl border bg-card">
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} className="flex items-center gap-3.5 p-4">
                <Skeleton className="size-5 shrink-0 rounded" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="ml-auto size-4 shrink-0" />
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
