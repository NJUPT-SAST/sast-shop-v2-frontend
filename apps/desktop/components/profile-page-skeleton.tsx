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

      <div
        className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(21rem,1fr)]"
        aria-hidden="true"
      >
        <section className="min-w-0 rounded-lg border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-7 shrink-0 rounded-md" />
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-7 rounded-md" />
            </div>
            <Skeleton className="h-8 w-24 rounded-md" />
          </div>
          <div className="mt-4 divide-y rounded-lg border">
            {Array.from({ length: 2 }, (_, index) => (
              <div
                key={index}
                className="flex min-w-0 items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Skeleton className="size-8 rounded-md" />
                  <Skeleton className="size-8 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex min-w-0 flex-col gap-5 rounded-lg border bg-card p-5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-7 shrink-0 rounded-md" />
                <Skeleton className="h-5 w-28" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 2 }, (_, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2.5 rounded-lg border px-3.5 py-3"
                  >
                    <Skeleton className="size-4 shrink-0 rounded-full" />
                    <Skeleton className="size-5 shrink-0 rounded" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </div>
            </div>

            <div className="h-px bg-border" />

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-7 shrink-0 rounded-md" />
                  <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-3.5 w-14" />
              </div>
              <div className="grid gap-2.5 2xl:grid-cols-2">
                {Array.from({ length: 2 }, (_, index) => (
                  <div
                    key={index}
                    className="flex min-h-14 items-center gap-2.5 rounded-lg border px-3.5"
                  >
                    <Skeleton className="size-5 shrink-0 rounded" />
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="ml-auto h-5 w-12 rounded-md" />
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="min-w-0 divide-y overflow-hidden rounded-lg border bg-card">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="flex min-h-14 items-center gap-3 px-4 py-3"
              >
                <Skeleton className="size-7 shrink-0 rounded-md" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="ml-auto size-4 shrink-0 rounded" />
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
