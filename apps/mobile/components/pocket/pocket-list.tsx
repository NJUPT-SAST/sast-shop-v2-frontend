"use client";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/mobile-link";
import { listMyPockets, type WestPocket } from "@sast-shop/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { RiUser3Line } from "@remixicon/react";
import { InfiniteListStatus } from "@/components/infinite-list-status";
import { Empty } from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import { BrandIllustration } from "../brand-illustration";
import { LoadFailure } from "../load-failure";
import {
  Card,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  pocketError,
  pocketMoney,
  pocketStatusBadgeVariant,
  pocketStatusLabel,
} from "@/lib/pocket";
import { PocketError, usePocketAction, usePocketOptions } from "./shared";

const pocketDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatPocketDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return pocketDateFormatter.format(date);
}

function PocketListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="正在加载 Pocket"
      className="grid min-w-0 gap-3 md:grid-cols-2"
    >
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} className="min-w-0 overflow-hidden rounded-lg">
          <CardHeader className="gap-2 p-4">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-5 w-36" aria-hidden="true" />
              <Skeleton className="h-5 w-14 rounded-md" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="size-6 rounded-full" aria-hidden="true" />
              <Skeleton className="h-4 w-24" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardFooter className="justify-between gap-3 border-t bg-muted/30 px-4 py-3">
            <Skeleton className="h-4 w-16" aria-hidden="true" />
            <Skeleton className="h-6 w-20" aria-hidden="true" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

export function PocketList({
  refreshKey = "",
  perspective,
}: {
  refreshKey?: string;
  perspective: "owner" | "member";
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <PocketListContent perspective={perspective} refreshKey={refreshKey} />
    </div>
  );
}
function PocketListContent({
  perspective,
  refreshKey,
}: {
  perspective: "owner" | "member";
  refreshKey: string;
}) {
  const options = usePocketOptions();
  const cacheScope = JSON.stringify([
    options.dataSource ?? "local",
    options.connectBaseUrl ?? "",
  ]);
  const resource = useCachedResource({
    cacheKey: `pocket:list:${perspective}:${cacheScope}`,
    load: () => listMyPockets({ perspective }, options),
    staleTime: 15_000,
    refreshKey,
  });
  const [extraState, setExtraState] = useState<{
    source: object | null;
    pockets: WestPocket[];
    nextPageToken: string | null;
    loadedPages: number;
  }>({ source: null, pockets: [], nextPageToken: null, loadedPages: 1 });
  const sourceRef = useRef<object | null>(null);

  useEffect(() => {
    sourceRef.current = resource.data ?? null;
  }, [resource.data]);

  const data = resource.data;
  const error = resource.error ? pocketError(resource.error) : "";
  const hasExtra = Boolean(data && extraState.source === data);
  const loadedPages = hasExtra ? extraState.loadedPages : 1;
  const pockets = data
    ? hasExtra
      ? mergePockets(data.pockets, extraState.pockets)
      : data.pockets
    : [];
  const nextPageToken = data
    ? hasExtra && extraState.nextPageToken !== null
      ? extraState.nextPageToken
      : data.nextPageToken
    : "";
  const action = usePocketAction();
  return (
    <>
      {!data && error ? (
        <LoadFailure
          variant="page"
          title="Pocket 加载失败"
          description={error}
          onRetry={() => void resource.refresh()}
        />
      ) : null}
      {data && error ? (
        <PocketError message={error} retry={() => void resource.refresh()} />
      ) : null}
      {!data && !error ? <PocketListSkeleton /> : null}
      {data && pockets.length === 0 ? (
        <Empty
          className="flex-1"
          illustration={<BrandIllustration name="pocket" size={112} />}
          title="还没有 Pocket"
          description={
            perspective === "owner"
              ? "发起 Pocket，记录分摊与收款"
              : "参与的分摊会显示在这里"
          }
          action={
            perspective === "owner" ? (
              <Button asChild size="touch">
                <Link href="/pocket/new">发起 Pocket</Link>
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {pockets.length > 0 ? (
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          {pockets.map((pocket) => {
            const createdAt = formatPocketDate(pocket.createdAt);
            return (
              <Link
                key={pocket.id}
                href={`/pocket/${pocket.id}`}
                className="group block min-w-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Card className="min-w-0 overflow-hidden rounded-2xl border-border/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors group-hover:border-primary/40 group-active:border-primary/40 group-active:bg-accent/25 motion-reduce:transition-none">
                  <CardHeader className="gap-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <CardTitle className="line-clamp-2 min-w-0 flex-1 text-base leading-6">
                        {pocket.title || "Pocket"}
                      </CardTitle>
                      <Badge
                        variant={pocketStatusBadgeVariant(pocket.status)}
                        className="shrink-0"
                      >
                        {pocketStatusLabel(pocket.status)}
                      </Badge>
                    </div>
                    <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                      <Avatar className="size-6 shrink-0">
                        <AvatarImage src={pocket.owner.avatarUrl} alt="" />
                        <AvatarFallback>
                          {Array.from(pocket.owner.name)[0] || (
                            <RiUser3Line className="size-4" />
                          )}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 truncate">
                        {pocket.owner.name || "收款人"}
                      </span>
                      <span className="shrink-0 text-xs">发起</span>
                      {createdAt ? (
                        <time
                          dateTime={pocket.createdAt ?? undefined}
                          className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground"
                        >
                          {createdAt}
                        </time>
                      ) : null}
                    </div>
                  </CardHeader>
                  <CardFooter className="mx-4 min-w-0 justify-between gap-3 border-t border-border/50 bg-transparent px-0 py-2.5">
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {pocket.participantCount} 人参与
                    </span>
                    <div className="flex shrink-0 items-baseline gap-1 text-right">
                      <span className="text-xs text-muted-foreground">
                        合计
                      </span>
                      <span className="text-lg font-semibold tabular-nums text-primary">
                        {pocketMoney(pocket.totalCents)}
                      </span>
                    </div>
                  </CardFooter>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : null}
      {data && pockets.length > 0 ? (
        <InfiniteListStatus
          hasMore={Boolean(nextPageToken)}
          loading={action.busy}
          error={Boolean(action.error)}
          hasItems={pockets.length > 0}
          showEndMessage={loadedPages > 1}
          loadingFallback={<PocketListSkeleton count={2} />}
          endMessageClassName="pt-6"
          onLoadMore={() => {
            const source = data;
            const pageToken = nextPageToken;
            if (!pageToken) return;
            void action.run(`more:${pageToken}`, async () => {
              const next = await listMyPockets(
                { perspective, pageToken },
                options,
              );
              if (sourceRef.current !== source) return;
              setExtraState((current) => ({
                source,
                pockets: mergePockets(
                  current.source === source ? current.pockets : [],
                  next.pockets,
                ),
                nextPageToken: next.nextPageToken,
                loadedPages:
                  (current.source === source ? current.loadedPages : 1) + 1,
              }));
            });
          }}
        />
      ) : null}
    </>
  );
}

function mergePockets(
  current: readonly WestPocket[],
  incoming: readonly WestPocket[],
): WestPocket[] {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !seen.has(item.id))];
}
