"use client";

import {
  listErrandTasks,
  listStores,
  type ErrandTaskStatusFilter,
  type DataSource,
  type Store,
} from "@sast-shop/api";
import {
  RiArrowRightSLine,
  RiFileList3Line,
  RiMapPinLine,
  RiStore2Line,
} from "@remixicon/react";
import Link from "@/components/mobile-link";
import { Button } from "@workspace/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
} from "@workspace/ui/components/collapsible";
import { Empty } from "@workspace/ui/components/empty";
import { ErrandFlowGuide } from "@workspace/ui/components/errand-flow-guide";
import { Card } from "@workspace/ui/components/card";
import { LoadFailure } from "@/components/load-failure";
import { BrandIllustration } from "@/components/brand-illustration";
import { ManagedImage } from "@/components/managed-image";
import { ErrandTaskCard } from "@/components/errand-task-card";
import { StoreCreateDialog } from "@/components/store-create-dialog";
import { getGroupTaskPreview } from "@/lib/errand-task-route";
import { isValidRouteId } from "@/lib/route-id";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { Skeleton } from "@workspace/ui/components/skeleton";

const activeStatuses: ErrandTaskStatusFilter[] = [
  "shopping",
  "pending_distributing",
  "distributing",
  "collecting_payment",
];

export function GroupOverviewClient({
  dataSource,
  connectBaseUrl,
  refreshKey,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  refreshKey?: string;
}) {
  const options = { dataSource, connectBaseUrl };
  const cacheScope = JSON.stringify([dataSource, connectBaseUrl]);
  const storesResource = useCachedResource({
    cacheKey: `group:stores:${cacheScope}`,
    load: () => listStores(options),
    staleTime: 300_000,
    refreshKey,
  });
  const tasksResource = useCachedResource({
    cacheKey: `group:tasks:${cacheScope}`,
    load: async () => {
      const tasks = await listErrandTasks({
        ...options,
        statuses: activeStatuses,
        page: 1,
        pageSize: 2,
      });
      return getGroupTaskPreview(tasks);
    },
    staleTime: 30_000,
    refreshKey,
  });
  const stores = storesResource.data ?? [];
  const tasks = tasksResource.data ?? [];
  const storeError = storesResource.error ? "店铺暂不可用，请稍后再试" : null;
  const taskError = tasksResource.error ? "采购任务暂不可用，请稍后再试" : null;

  return (
    <div className="flex flex-1 flex-col pt-4 pb-6">
      <section className="mb-5 flex flex-col gap-3">
        <h1 className="text-2xl font-bold leading-8 tracking-tight">团购</h1>
        <ErrandFlowGuide />
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            href="/group/errand"
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Card className="flex h-full items-center gap-2.5 rounded-2xl border-primary/15 bg-section-highlight px-3 py-3 text-section-highlight-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors active:opacity-85">
              <BrandIllustration name="errand" size={36} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                跑腿大厅
              </span>
              <RiArrowRightSLine
                aria-hidden="true"
                className="size-4 shrink-0 opacity-70"
              />
            </Card>
          </Link>
          <Link
            href="/group/templates"
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Card className="flex h-full items-center gap-2.5 rounded-2xl border-border/60 px-3 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-primary/30 active:bg-accent/30">
              <BrandIllustration name="template" size={36} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                商品模板
              </span>
              <RiArrowRightSLine
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
            </Card>
          </Link>
        </div>
      </section>

      <Collapsible open={tasks.length > 0 || Boolean(taskError)}>
        <CollapsibleContent>
          <section className="flex flex-col gap-3 pb-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="min-w-0 text-[17px] font-semibold leading-6 tracking-tight">
                进行中的任务
              </h2>
              {tasks.length > 0 ? (
                <Button asChild variant="text" size="touch" className="-mr-3">
                  <Link href="/orders?type=errand&view=captain">
                    <RiFileList3Line
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    全部任务
                  </Link>
                </Button>
              ) : null}
            </div>

            {tasksResource.error && tasksResource.data ? (
              <LoadFailure
                variant="compact"
                title="采购任务更新失败"
                description="已保留上次加载的采购任务"
                onRetry={() => void tasksResource.refresh()}
              />
            ) : null}

            {taskError && !tasksResource.data ? (
              <LoadFailure
                variant="section"
                title="采购任务加载失败"
                description={taskError}
                onRetry={() => void tasksResource.refresh()}
              />
            ) : (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                {tasks.map((task) => (
                  <ErrandTaskCard key={task.id} task={task} options={options} />
                ))}
              </div>
            )}
          </section>
        </CollapsibleContent>
      </Collapsible>

      <section className="mb-8 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 text-[17px] font-semibold leading-6 tracking-tight">
            店铺拼单
          </h2>
          <StoreCreateDialog
            dataSource={dataSource}
            connectBaseUrl={connectBaseUrl}
            returnTo="/group"
          >
            <Button variant="text" size="touch" className="-mr-3">
              <RiStore2Line data-icon="inline-start" aria-hidden="true" />
              创建店铺
            </Button>
          </StoreCreateDialog>
        </div>

        {storesResource.error && storesResource.data ? (
          <LoadFailure
            variant="compact"
            title="店铺更新失败"
            description="已保留上次加载的店铺信息"
            onRetry={() => void storesResource.refresh()}
          />
        ) : null}

        {storesResource.loading && !storesResource.data ? (
          <div
            className="grid grid-cols-1 gap-2.5 md:grid-cols-2"
            role="status"
            aria-label="正在加载店铺"
          >
            {Array.from({ length: 2 }, (_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="flex items-center gap-3 rounded-2xl border bg-card p-3"
              >
                <Skeleton className="size-14 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3.5 w-3/5" />
                </div>
                <Skeleton className="size-4 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        ) : storeError && !storesResource.data ? (
          <LoadFailure
            variant="section"
            title="店铺信息加载失败"
            description={storeError}
            onRetry={() => void storesResource.refresh()}
          />
        ) : stores.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {stores.map((store) =>
              isValidRouteId(store.id) ? (
                <Link
                  key={store.id}
                  href={`/group/shop/${store.id}`}
                  prefetch={false}
                  className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <StoreCard store={store} />
                </Link>
              ) : (
                <div key={store.id} className="rounded-2xl opacity-70">
                  <StoreCard store={store} />
                </div>
              ),
            )}
          </div>
        ) : (
          <Empty
            illustration={<BrandIllustration name="store" size={96} />}
            title="暂无店铺"
          />
        )}
      </section>
    </div>
  );
}

function StoreCard({ store }: { store: Store }) {
  return (
    <Card className="flex items-center gap-3.5 overflow-hidden rounded-2xl border-border/60 p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-primary/30 active:bg-accent/30">
      {store.logoUrl ? (
        <ManagedImage
          src={store.logoUrl}
          alt={store.name}
          className="size-12 shrink-0 rounded-xl"
          imageClassName="p-1.5"
        />
      ) : (
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-image-surface">
          <BrandIllustration name="store" size={34} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold leading-6">
          {store.name}
        </p>
        {store.address ? (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <RiMapPinLine className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{store.address}</span>
          </p>
        ) : null}
      </div>
      <RiArrowRightSLine
        aria-hidden="true"
        className="size-5 shrink-0 text-muted-foreground"
      />
    </Card>
  );
}
