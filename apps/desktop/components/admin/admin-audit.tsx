"use client";

import { useState } from "react";
import { RiArrowDownSLine } from "@remixicon/react";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import {
  adminDomains,
  listAdminAudit,
  listAdminCorrections,
  type AdminAudit,
  type AdminCorrection,
  type AdminDomain,
} from "@sast-shop/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import { Empty } from "@workspace/ui/components/empty";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import {
  actionLabels,
  adminDate,
  adminStatus,
  adminStatusVariant,
  domainLabels,
  resourceLabels,
} from "@/lib/admin-fields";
import {
  AdminError,
  AdminFields,
  AdminPagination,
  AdminSelect,
} from "./admin-common";
import { AdminCorrectionRecovery } from "./admin-correction-recovery";
import { useAdminSession } from "./admin-session";

interface AuditDraftFilters {
  resourceId: string;
  actorId: string;
  status: string;
  createdFrom: string;
  createdTo: string;
}

const emptyDraftFilters: AuditDraftFilters = {
  resourceId: "",
  actorId: "",
  status: "all",
  createdFrom: "",
  createdTo: "",
};

const emptyAppliedFilters = {
  page: 1,
  resourceId: "",
  actorId: "",
  status: "",
  createdFrom: "",
  createdTo: "",
};

export function AdminAuditView() {
  const { options, identity } = useAdminSession();
  const [domain, setDomain] = useState<AdminDomain>("user");
  const [tab, setTab] = useState<"audit" | "corrections">("audit");
  const [filters, setFilters] = useState(emptyAppliedFilters);
  const [draft, setDraft] = useState<AuditDraftFilters>(emptyDraftFilters);
  const [expanded, setExpanded] = useState<string | null>(null);
  const result = useCachedResource<{
    audits: AdminAudit[];
    corrections: AdminCorrection[];
    total: number;
  }>({
    cacheKey: JSON.stringify([
      "admin:audit",
      identity.id,
      identity.authVersion,
      domain,
      filters,
      tab,
    ]),
    load: async () => {
      if (tab === "audit") {
        const value = await listAdminAudit(domain, filters, options);
        return { audits: value.entries, corrections: [], total: value.total };
      }
      const value = await listAdminCorrections(domain, filters, options);
      return { audits: [], corrections: value.corrections, total: value.total };
    },
    staleTime: 5_000,
  });
  const audits = result.data?.audits ?? [];
  const corrections = result.data?.corrections ?? [];
  const total = result.data?.total ?? 0;
  const busy = result.loading;
  const error = result.error
    ? result.error instanceof Error
      ? result.error.message
      : "记录加载失败"
    : "";
  const load = result.refresh;
  const itemCount = tab === "audit" ? audits.length : corrections.length;
  function switchTab(value: typeof tab) {
    setTab(value);
    setExpanded(null);
    setDraft((current) => ({
      ...emptyDraftFilters,
      resourceId: current.resourceId,
    }));
    setFilters((current) => ({
      ...emptyAppliedFilters,
      resourceId: current.resourceId,
    }));
  }
  function resetFilters() {
    setDraft(emptyDraftFilters);
    setFilters(emptyAppliedFilters);
    setExpanded(null);
  }
  const hasFilters = Boolean(
    draft.resourceId ||
    draft.actorId ||
    draft.status !== "all" ||
    draft.createdFrom ||
    draft.createdTo ||
    filters.resourceId ||
    filters.actorId ||
    filters.status ||
    filters.createdFrom ||
    filters.createdTo,
  );
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">操作记录</h1>
        <Button variant="outline" disabled={busy} onClick={() => void load()}>
          刷新
        </Button>
      </header>
      <Tabs
        value={tab}
        onValueChange={(value) => switchTab(value as "audit" | "corrections")}
      >
        <TabsList aria-label="记录类型">
          <TabsTrigger value="audit">操作审计</TabsTrigger>
          <TabsTrigger value="corrections">交易处理进度</TabsTrigger>
        </TabsList>
      </Tabs>
      <form
        className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters({
            page: 1,
            resourceId: draft.resourceId.trim(),
            actorId: draft.actorId.trim(),
            status: draft.status === "all" ? "" : draft.status,
            createdFrom: draft.createdFrom,
            createdTo: draft.createdTo,
          });
        }}
      >
        <label className="flex w-36 flex-col gap-1.5">
          <span className="block text-xs font-medium text-muted-foreground">
            业务
          </span>
          <AdminSelect
            label="业务"
            value={domain}
            onChange={(value) => {
              setDomain(value as AdminDomain);
              setFilters((current) => ({ ...current, page: 1 }));
              setExpanded(null);
            }}
            choices={adminDomains.map((key) => ({
              value: key,
              label: domainLabels[key],
            }))}
          />
        </label>
        <label className="flex w-44 flex-col gap-1.5">
          <span className="block text-xs font-medium text-muted-foreground">
            业务记录 ID
          </span>
          <Input
            name="resourceId"
            className="font-mono tabular-nums"
            value={draft.resourceId}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                resourceId: event.target.value,
              }))
            }
            placeholder="订单、用户或活动 ID"
          />
        </label>
        {tab === "audit" ? (
          <>
            <label className="flex w-36 flex-col gap-1.5">
              <span className="block text-xs font-medium text-muted-foreground">
                操作人 ID
              </span>
              <Input
                name="actorId"
                className="font-mono tabular-nums"
                value={draft.actorId}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    actorId: event.target.value,
                  }))
                }
              />
            </label>
            <label className="flex w-52 flex-col gap-1.5">
              <span className="block text-xs font-medium text-muted-foreground">
                起始时间
              </span>
              <Input
                name="from"
                type="datetime-local"
                value={draft.createdFrom}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    createdFrom: event.target.value,
                  }))
                }
              />
            </label>
            <label className="flex w-52 flex-col gap-1.5">
              <span className="block text-xs font-medium text-muted-foreground">
                结束时间
              </span>
              <Input
                name="to"
                type="datetime-local"
                value={draft.createdTo}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    createdTo: event.target.value,
                  }))
                }
              />
            </label>
          </>
        ) : (
          <label className="flex w-40 flex-col gap-1.5">
            <span className="block text-xs font-medium text-muted-foreground">
              执行状态
            </span>
            <AdminSelect
              name="status"
              label="执行状态"
              value={draft.status}
              onChange={(status) =>
                setDraft((current) => ({ ...current, status }))
              }
              choices={[
                { value: "all", label: "全部状态" },
                { value: "preview", label: "待执行" },
                { value: "executing", label: "执行中" },
                { value: "retrying", label: "正在恢复" },
                { value: "completed", label: "已完成" },
                { value: "needs_attention", label: "待人工核查" },
                { value: "failed", label: "失败" },
              ]}
            />
          </label>
        )}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={busy}>
            查询
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !hasFilters}
            onClick={resetFilters}
          >
            重置
          </Button>
        </div>
      </form>
      {error ? <AdminError message={error} retry={() => void load()} /> : null}
      <section className="rounded-lg border bg-card p-4" aria-busy={busy}>
        {busy && !itemCount ? (
          <div role="status" className="space-y-3">
            <span className="sr-only">正在加载记录…</span>
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
              >
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-4 w-36" />
              </div>
            ))}
          </div>
        ) : itemCount > 0 ? (
          <div className="space-y-3">
            {tab === "audit"
              ? audits.map((entry) => (
                  <Collapsible
                    key={entry.id}
                    open={expanded === entry.id}
                    onOpenChange={(open) => setExpanded(open ? entry.id : null)}
                    asChild
                  >
                    <article className="overflow-hidden rounded-lg border">
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="group/trigger flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left text-sm transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                        >
                          <span className="min-w-0 font-medium">
                            {actionLabels[entry.action] ?? entry.action} ·{" "}
                            {resourceLabels[entry.resource]}{" "}
                            <span className="font-mono tabular-nums">
                              {entry.resourceId}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                            <span>
                              操作人{" "}
                              <span className="font-mono tabular-nums">
                                {entry.actorId}
                              </span>{" "}
                              ·{" "}
                              <span className="font-mono tabular-nums">
                                {adminDate(entry.createdAt)}
                              </span>
                            </span>
                            <RiArrowDownSLine
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none group-data-[state=open]/trigger:rotate-180"
                            />
                          </span>
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="space-y-4 border-t p-4">
                          <AdminFields
                            fields={[
                              {
                                key: "reason",
                                label: "处理原因",
                                value: entry.reason,
                              },
                              {
                                key: "evidence",
                                label: "核查依据",
                                value: entry.evidence,
                              },
                              {
                                key: "request",
                                label: "请求编号",
                                value: entry.requestId,
                              },
                            ]}
                          />
                          <div className="grid gap-4 lg:grid-cols-2">
                            <section className="space-y-3 rounded-md border bg-secondary/40 p-3">
                              <h2 className="text-sm font-medium">操作前</h2>
                              <AdminFields fields={entry.before} />
                            </section>
                            <section className="space-y-3 rounded-md border bg-secondary/40 p-3">
                              <h2 className="text-sm font-medium">操作后</h2>
                              <AdminFields fields={entry.after} />
                            </section>
                          </div>
                        </div>
                      </CollapsibleContent>
                    </article>
                  </Collapsible>
                ))
              : corrections.map((entry) => (
                  <Collapsible
                    key={entry.id}
                    open={expanded === entry.id}
                    onOpenChange={(open) => setExpanded(open ? entry.id : null)}
                    asChild
                  >
                    <article className="overflow-hidden rounded-lg border">
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="group/trigger flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left text-sm transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                        >
                          <span className="min-w-0 font-medium">
                            {actionLabels[entry.action] ?? entry.action} ·{" "}
                            <span className="font-mono tabular-nums">
                              {entry.resourceId}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant={adminStatusVariant(entry.status)}>
                              {adminStatus(entry.status)}
                            </Badge>
                            <span className="font-mono tabular-nums">
                              {adminDate(entry.updatedAt)}
                            </span>
                            <RiArrowDownSLine
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none group-data-[state=open]/trigger:rotate-180"
                            />
                          </span>
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="space-y-4 border-t p-4">
                          <AdminFields
                            fields={[
                              {
                                key: "reason",
                                label: "处理原因",
                                value: entry.reason,
                              },
                              {
                                key: "evidence",
                                label: "核查依据",
                                value: entry.evidence,
                              },
                            ]}
                          />
                          <AdminCorrectionRecovery
                            key={`${entry.id}:${entry.updatedAt}`}
                            domain={domain}
                            correction={entry}
                            onChanged={() => void load()}
                          />
                        </div>
                      </CollapsibleContent>
                    </article>
                  </Collapsible>
                ))}
          </div>
        ) : (
          <Empty
            title="暂无符合条件的记录"
            description={
              hasFilters ? "尝试调整筛选条件或重置后重试" : undefined
            }
            action={
              hasFilters ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  重置筛选
                </Button>
              ) : undefined
            }
          />
        )}
        <AdminPagination
          page={filters.page}
          total={total}
          busy={busy}
          onChange={(page) => setFilters((current) => ({ ...current, page }))}
        />
      </section>
    </div>
  );
}
