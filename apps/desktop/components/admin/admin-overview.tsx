"use client";

import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import Link from "next/link";
import { adminDomains, getAdminStats, type AdminDomain } from "@sast-shop/api";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { adminMoney, domainLabels } from "@/lib/admin-fields";
import { AdminError } from "./admin-common";
import { useAdminSession } from "./admin-session";

type Metrics = Awaited<ReturnType<typeof getAdminStats>>;

const countFormatter = new Intl.NumberFormat("zh-CN");
const domainSectionHref: Record<AdminDomain, string> = {
  user: "/admin/users",
  catalog: "/admin/stores",
  spot: "/admin/orders",
  errand: "/admin/tasks",
  payment: "/admin/bills",
  pocket: "/admin/pockets",
};

function formatMetricCount(value: string | number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? countFormatter.format(parsed) : value;
}

export function AdminOverview() {
  const { identity, options } = useAdminSession();
  const stats = useCachedResource<
    Array<{ domain: AdminDomain; metrics: Metrics; error: string }>
  >({
    cacheKey: JSON.stringify([
      "admin:stats",
      identity.id,
      identity.authVersion,
    ]),
    staleTime: 15_000,
    load: async () => {
      const responses = await Promise.allSettled(
        adminDomains.map((domain) => getAdminStats(domain, options)),
      );
      return responses.map((response, index) => ({
        domain: adminDomains[index],
        metrics: response.status === "fulfilled" ? response.value : [],
        error:
          response.status === "rejected"
            ? response.reason instanceof Error
              ? response.reason.message
              : "统计加载失败"
            : "",
      }));
    },
  });
  const result = stats.data ?? [];
  const busy = stats.loading;
  const load = stats.refresh;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">运营概览</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/audit">操作记录</Link>
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => void load()}>
            {busy ? "刷新中…" : "刷新统计"}
          </Button>
        </div>
      </header>
      {busy && !result.length ? (
        <div
          role="status"
          aria-busy="true"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          <span className="sr-only">正在读取各业务统计…</span>
          {adminDomains.map((domain) => (
            <div
              key={domain}
              aria-hidden="true"
              className="space-y-4 rounded-lg border bg-card p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-4 w-8" />
              </div>
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex items-baseline justify-between gap-4"
                  >
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-6 w-16" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.map(({ domain, metrics, error }) => (
            <section
              key={domain}
              className="space-y-4 rounded-lg border bg-card p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">{domainLabels[domain]}</h2>
                <Link
                  href={domainSectionHref[domain]}
                  className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  查看
                </Link>
              </div>
              {error ? (
                <AdminError message={error} retry={() => void load()} />
              ) : metrics.length ? (
                <dl className="space-y-3">
                  {metrics.map((metric) => (
                    <div
                      key={metric.key}
                      className="flex items-baseline justify-between gap-4"
                    >
                      <dt className="min-w-0 text-sm text-muted-foreground">
                        {metric.label}
                      </dt>
                      <dd className="shrink-0 text-xl font-semibold tabular-nums">
                        {metric.isMoney
                          ? adminMoney(metric.value)
                          : formatMetricCount(metric.value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">暂无统计数据</p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
