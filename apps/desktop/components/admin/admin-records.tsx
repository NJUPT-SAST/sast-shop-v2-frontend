"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAdminRecord,
  listAdminRecords,
  type AdminRecord,
  type AdminResource,
  type AdminListFilter,
} from "@sast-shop/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { Empty } from "@workspace/ui/components/empty";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useCachedResource } from "@workspace/ui/hooks/use-cached-resource";
import {
  actionLabels,
  adminDate,
  adminMoney,
  adminStatus,
  adminStatusChoices,
  adminStatusVariant,
  isDestructiveAdminAction,
  isRoleAction,
  resourceLabels,
  sectionResources,
} from "@/lib/admin-fields";
import {
  AdminError,
  AdminFields,
  AdminPagination,
  AdminSelect,
} from "./admin-common";
import { useAdminSession } from "./admin-session";
import { AdminActionDialog } from "./admin-action";

interface RecordDraftFilters {
  keyword: string;
  status: string;
  userId: string;
  createdFrom: string;
  createdTo: string;
}

const emptyDraftFilters: RecordDraftFilters = {
  keyword: "",
  status: "all",
  userId: "",
  createdFrom: "",
  createdTo: "",
};

export function AdminRecordsView({
  resource,
  title,
  initialId,
}: {
  resource: AdminResource;
  title: string;
  description?: string;
  initialId?: string;
}) {
  const { options, identity, refresh: refreshIdentity } = useAdminSession();
  const [filters, setFilters] = useState<AdminListFilter>({ page: 1 });
  const [draft, setDraft] = useState<RecordDraftFilters>(emptyDraftFilters);
  const list = useCachedResource({
    cacheKey: JSON.stringify([
      "admin:records",
      identity.id,
      identity.authVersion,
      resource,
      filters,
    ]),
    load: () => listAdminRecords(resource, filters, options),
    staleTime: 15_000,
  });
  const records = list.data?.records ?? [];
  const total = list.data?.total ?? 0;
  const busy = list.loading;
  const error = list.error
    ? list.error instanceof Error
      ? list.error.message
      : "列表加载失败"
    : "";
  const load = list.refresh;
  const [selectedId, setSelectedId] = useState<string | null>(
    initialId ?? null,
  );
  const [detail, setDetail] = useState<{
    record: AdminRecord;
    related: AdminRecord[];
  } | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [operation, setOperation] = useState<{
    record: AdminRecord;
    action: string;
  } | null>(null);
  const detailEpoch = useRef(0);
  const detailRef = useRef<HTMLElement>(null);
  const loadDetail = useCallback(
    async (id: string) => {
      const epoch = ++detailEpoch.current;
      setDetailBusy(true);
      setDetailError("");
      setDetail(null);
      try {
        const result = await getAdminRecord(resource, id, options);
        if (epoch === detailEpoch.current) setDetail(result);
      } catch (reason) {
        if (epoch === detailEpoch.current)
          setDetailError(
            reason instanceof Error ? reason.message : "详情加载失败",
          );
      } finally {
        if (epoch === detailEpoch.current) setDetailBusy(false);
      }
    },
    [resource, options],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (selectedId) void loadDetail(selectedId);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedId, loadDetail]);
  useEffect(() => {
    if (!selectedId) return;
    if (typeof detailRef.current?.scrollIntoView === "function") {
      detailRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [selectedId]);
  function changed() {
    void load();
    if (selectedId) void loadDetail(selectedId);
    if (resource === "user") void refreshIdentity();
  }
  function closeDetail() {
    detailEpoch.current++;
    setSelectedId(null);
    setDetail(null);
  }
  function resetFilters() {
    setDraft(emptyDraftFilters);
    setFilters({ page: 1 });
  }
  const hasFilters = Boolean(
    draft.keyword ||
    draft.status !== "all" ||
    draft.userId ||
    draft.createdFrom ||
    draft.createdTo ||
    filters.keyword ||
    filters.status ||
    filters.userId ||
    filters.createdFrom ||
    filters.createdTo,
  );
  function create() {
    setOperation({
      action: "create",
      record: {
        resource,
        id: "",
        title: "",
        status: "",
        ownerId: "",
        createdAt: null,
        updatedAt: null,
        round: "0",
        amountCents: null,
        fields: [],
        allowedActions: [],
      },
    });
  }
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={busy}>
            刷新
          </Button>
          {["store", "product"].includes(resource) &&
          identity.capabilities.includes("catalog.manage") ? (
            <Button onClick={create}>新建{resourceLabels[resource]}</Button>
          ) : null}
        </div>
      </header>
      <form
        className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters({
            page: 1,
            keyword: draft.keyword.trim(),
            status: draft.status === "all" ? "" : draft.status,
            userId: draft.userId.trim(),
            createdFrom: draft.createdFrom,
            createdTo: draft.createdTo,
          });
        }}
      >
        <label className="flex min-w-40 flex-1 flex-col gap-1.5">
          <span className="block text-xs font-medium text-muted-foreground">
            名称或编号
          </span>
          <Input
            name="keyword"
            value={draft.keyword}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                keyword: event.target.value,
              }))
            }
            placeholder="搜索名称、编号或条码"
          />
        </label>
        <label className="flex w-32 flex-col gap-1.5">
          <span className="block text-xs font-medium text-muted-foreground">
            状态
          </span>
          <AdminSelect
            name="status"
            label="状态筛选"
            value={draft.status}
            onChange={(status) =>
              setDraft((current) => ({ ...current, status }))
            }
            choices={adminStatusChoices(resource)}
          />
        </label>
        <label className="flex w-36 flex-col gap-1.5">
          <span className="block text-xs font-medium text-muted-foreground">
            关联用户 ID
          </span>
          <Input
            name="userId"
            className="font-mono tabular-nums"
            value={draft.userId}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                userId: event.target.value,
              }))
            }
            placeholder="用户 ID"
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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th className="px-2.5 py-2.5 font-medium">记录</th>
                <th className="px-2.5 py-2.5 font-medium">状态</th>
                <th className="px-2.5 py-2.5 font-medium">所属用户</th>
                <th className="px-2.5 py-2.5 text-right font-medium tabular-nums">
                  金额
                </th>
                <th className="px-2.5 py-2.5 font-medium">最近更新</th>
                <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {busy && !records.length
                ? Array.from({ length: 6 }).map((_, index) => (
                    <tr
                      key={index}
                      aria-hidden="true"
                      className="border-b last:border-0"
                    >
                      <td className="px-2.5 py-3">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="mt-1.5 h-3 w-24" />
                      </td>
                      <td className="px-2.5 py-3">
                        <Skeleton className="h-5 w-14" />
                      </td>
                      <td className="px-2.5 py-3">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-2.5 py-3 text-right">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </td>
                      <td className="px-2.5 py-3">
                        <Skeleton className="h-4 w-28" />
                      </td>
                      <td className="px-2.5 py-3 text-right">
                        <Skeleton className="ml-auto h-8 w-24" />
                      </td>
                    </tr>
                  ))
                : records.map((record) => {
                    const isSelected = selectedId === record.id;
                    return (
                      <tr
                        key={record.id}
                        className={`border-b transition-colors last:border-0 ${
                          isSelected ? "bg-accent/60" : "hover:bg-secondary/40"
                        }`}
                      >
                        <td className="max-w-60 px-2.5 py-2.5">
                          <p className="truncate font-medium">
                            {record.title || record.id}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            <span className="font-mono tabular-nums">
                              {record.id}
                            </span>
                            {record.round !== "0" ? (
                              <span className="tabular-nums">
                                {" "}
                                · 第 {record.round} 轮
                              </span>
                            ) : null}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <Badge variant={adminStatusVariant(record.status)}>
                            {adminStatus(record.status)}
                          </Badge>
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-xs tabular-nums">
                          {record.ownerId || "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {adminMoney(record.amountCents)}
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                          {adminDate(record.updatedAt)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if (selectedId === record.id) {
                                void loadDetail(record.id);
                                return;
                              }
                              detailEpoch.current++;
                              setDetail(null);
                              setSelectedId(record.id);
                            }}
                          >
                            查看与处理
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
        {busy && !records.length ? (
          <span role="status" className="sr-only">
            正在加载记录…
          </span>
        ) : null}
        {!busy && !records.length ? (
          <Empty
            title="没有符合条件的记录"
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
        ) : null}
        <AdminPagination
          page={filters.page ?? 1}
          total={total}
          busy={busy}
          onChange={(page) => setFilters((current) => ({ ...current, page }))}
        />
      </section>
      {selectedId ? (
        <section
          ref={detailRef}
          className="space-y-4 rounded-lg border bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <h2 className="text-lg font-semibold">
                记录详情 ·{" "}
                <span className="font-mono tabular-nums">{selectedId}</span>
              </h2>
              <CopyButton value={selectedId} label="记录编号" />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={detailBusy}
                onClick={() => void loadDetail(selectedId)}
              >
                刷新详情
              </Button>
              <Button variant="ghost" size="sm" onClick={closeDetail}>
                收起
              </Button>
            </div>
          </div>
          {detailBusy && !detail ? (
            <div role="status" aria-busy="true" className="space-y-4">
              <span className="sr-only">正在加载详情…</span>
              <div aria-hidden="true" className="flex items-center gap-2">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-4 w-40" />
              </div>
              <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="space-y-1.5">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-4 w-44" />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {detailError ? (
            <AdminError
              message={detailError}
              retry={() => void loadDetail(selectedId)}
            />
          ) : null}
          {detail ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={adminStatusVariant(detail.record.status)}>
                  {adminStatus(detail.record.status)}
                </Badge>
                <span className="text-sm text-muted-foreground tabular-nums">
                  第 {detail.record.round} 轮 ·{" "}
                  <span className="font-mono">
                    {adminDate(detail.record.updatedAt)}
                  </span>
                </span>
              </div>
              <AdminFields fields={detail.record.fields} />
              {sourceRecordLink(detail.record) ? (
                <div className="space-y-2 rounded-lg border border-primary/20 bg-section-highlight p-3 text-sm text-section-highlight-foreground">
                  <p>
                    此账单属于关联交易。退款或撤销收款请从源交易整单处理，确保订单、库存与账单一致。
                  </p>
                  <Button asChild variant="outline">
                    <Link href={sourceRecordLink(detail.record)!}>
                      查看并处理源交易
                    </Link>
                  </Button>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {detail.record.allowedActions
                  .filter(
                    (action) =>
                      actionLabels[action] &&
                      (!isRoleAction(action) || identity.role === "superadmin"),
                  )
                  .map((action) => (
                    <Button
                      key={action}
                      variant={
                        isDestructiveAdminAction(action)
                          ? "destructive"
                          : "outline"
                      }
                      onClick={() =>
                        setOperation({ record: detail.record, action })
                      }
                    >
                      {actionLabels[action]}
                    </Button>
                  ))}
              </div>
              {detail.related.length ? (
                <div className="space-y-3 border-t pt-4">
                  <h3 className="font-medium">关联记录</h3>
                  {detail.related.map((record) => (
                    <div
                      key={`${record.resource}:${record.id}`}
                      className="rounded-lg border p-3.5"
                    >
                      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-medium">
                        <span>
                          {resourceLabels[record.resource]} ·{" "}
                          {record.title || record.id}
                        </span>
                        <Badge variant={adminStatusVariant(record.status)}>
                          {adminStatus(record.status)}
                        </Badge>
                      </div>
                      <AdminFields fields={record.fields} />
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="mt-3"
                      >
                        <Link href={recordLink(record.resource, record.id)}>
                          查看关联记录
                        </Link>
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
      {operation ? (
        <AdminActionDialog
          key={`${operation.record.id}:${operation.action}:${operation.record.updatedAt}`}
          {...operation}
          onClose={() => setOperation(null)}
          onChanged={changed}
        />
      ) : null}
    </div>
  );
}

function recordLink(resource: AdminResource, id: string) {
  const section = Object.entries(sectionResources).find(
    ([, value]) => value === resource,
  )?.[0];
  return `/admin/${section ?? "audit"}?id=${encodeURIComponent(id)}`;
}
function sourceRecordLink(record: AdminRecord) {
  if (record.resource !== "bill") return null;
  const sourceType = record.fields.find(
    (field) => field.key === "source_type",
  )?.value;
  const sourceId = record.fields.find(
    (field) => field.key === "source_id",
  )?.value;
  const resources: Record<string, AdminResource> = {
    spot_order: "spot_order",
    errand_task: "errand_task",
    west_pocket: "pocket",
  };
  const resource = sourceType ? resources[sourceType] : undefined;
  return resource && sourceId ? recordLink(resource, sourceId) : null;
}
