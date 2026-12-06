"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
  RiStore2Line,
  RiUser3Line,
} from "@remixicon/react";
import {
  createErrandTask,
  type DataSource,
  type ErrandDemandDetailGroup,
} from "@sast-shop/api";
import {
  calculateErrandSelectionTotals,
  formatErrandDisplayCount,
  formatPrice,
  toggleProductSelection,
  toggleRequesterSelection,
  type ErrandSelectionGroup,
} from "@sast-shop/domain";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Empty } from "@workspace/ui/components/empty";
import { Field, FieldLabel } from "@workspace/ui/components/field";
import { LoadFailure } from "@workspace/ui/components/load-failure";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";

import { ManagedImage } from "@/components/managed-image";
import { useTransactionAgreement } from "./transaction-agreement-provider";

function ErrandDemandDetailContent({
  dataSource,
  connectBaseUrl,
  storeId,
  storeName,
  details,
  error,
}: {
  dataSource: DataSource;
  connectBaseUrl?: string;
  storeId: string;
  storeName: string;
  details: ErrandDemandDetailGroup[];
  error: string | null;
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const submittingRef = useRef(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const groups = useMemo<ErrandSelectionGroup[]>(
    () =>
      details.map((group) => ({
        productId: group.productTemplate.id,
        estimatedUnitPriceCents: group.estimatedUnitPriceCents,
        requesters: group.requesters.map((requester) => ({
          errandDemandItemId: requester.errandDemandItemId,
          demandLifecycleRound: requester.demandLifecycleRound,
          quantity: requester.quantity,
          serviceFeePerUnitCents: requester.serviceFeePerUnitCents,
          updatedAt: requester.updatedAt,
        })),
      })),
    [details],
  );
  const totals = useMemo(
    () => calculateErrandSelectionTotals(groups, selectedIds),
    [groups, selectedIds],
  );
  const demandItems = useMemo(
    () =>
      details.flatMap((group) =>
        group.requesters.flatMap((requester) =>
          requester.errandDemandItemId &&
          requester.updatedAt &&
          selectedIds.has(requester.errandDemandItemId)
            ? [
                {
                  errandDemandItemId: requester.errandDemandItemId,
                  demandLifecycleRound: requester.demandLifecycleRound,
                  updatedAt: requester.updatedAt,
                },
              ]
            : [],
        ),
      ),
    [details, selectedIds],
  );

  async function submitTask() {
    if (submittingRef.current || demandItems.length === 0) return;
    const selectedDemandItems = demandItems;
    if (!(await ensureAgreement(() => setConfirmOpen(false)))) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await createErrandTask(
        { storeId, demandItems: selectedDemandItems },
        { dataSource, connectBaseUrl },
      );
      toast.success("接单成功，已创建采购任务");
      setConfirmOpen(false);
      router.push(`/group/purchase/${result.errandTaskId}`);
    } catch (error) {
      setNeedsVerification(true);
      setConfirmOpen(false);
      toast.error(
        error instanceof Error
          ? error.message
          : "接单结果待核实，请到采购任务确认",
      );
      router.refresh();
      setSubmitting(false);
    }
  }

  if (error) {
    return (
      <LoadFailure
        variant="page"
        title="需求详情加载失败"
        description={error}
        onRetry={() => router.refresh()}
        secondaryAction={
          <Button asChild variant="outline">
            <Link href="/group/errand">返回跑腿大厅</Link>
          </Button>
        }
      />
    );
  }

  if (details.length === 0) {
    return (
      <Empty
        icon={<RiStore2Line className="size-5" aria-hidden="true" />}
        title="这个店铺暂无可接单需求"
        action={
          <Button asChild variant="outline">
            <Link href="/group/errand">返回跑腿大厅</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2.5 h-8 text-muted-foreground hover:text-foreground"
          >
            <Link href="/group/errand">
              <RiArrowLeftLine data-icon="inline-start" aria-hidden="true" />
              返回大厅
            </Link>
          </Button>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{storeName}</h1>
      </section>

      {needsVerification ? (
        <Alert role="status">
          <RiErrorWarningLine aria-hidden="true" />
          <AlertTitle>接单结果待核实</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>请查看采购任务后重新进入此页面。</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/group">查看进行中的任务</Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid min-w-0 gap-4 xl:grid-cols-2">
        {details.map((group, index) => (
          <DemandGroupCard
            key={`${group.errandDemandId}-${group.productTemplate.id}`}
            group={group}
            selectionGroup={groups[index]!}
            selectedIds={selectedIds}
            disabled={submitting}
            onSelectedIdsChange={setSelectedIds}
          />
        ))}
      </section>

      <Card
        data-translucent="card"
        className="sticky bottom-4 z-10 border-primary/20 bg-card/95 shadow-lg backdrop-blur-xl"
      >
        <CardContent className="flex min-w-0 flex-wrap items-center justify-between gap-4 p-4">
          <div className="min-w-0">
            <p className="text-sm tabular-nums text-muted-foreground">
              已选 {formatErrandDisplayCount(totals.selectedRowCount)} 行 ·{" "}
              {formatErrandDisplayCount(totals.selectedQuantity)} 件
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-xl font-semibold tabular-nums text-primary">
                {formatPrice(totals.totalAmountCents)}
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">
                商品 {formatPrice(totals.productAmountCents)} ·{" "}
                <span className="text-service-fee">
                  跑腿费 {formatPrice(totals.serviceFeeCents)}
                </span>
              </span>
            </div>
          </div>
          <Button
            type="button"
            disabled={
              demandItems.length === 0 || submitting || needsVerification
            }
            onClick={() => setConfirmOpen(true)}
          >
            <RiCheckboxCircleLine data-icon="inline-start" aria-hidden="true" />
            确认接单
          </Button>
        </CardContent>
      </Card>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!submitting) setConfirmOpen(open);
        }}
      >
        <DialogContent showCloseButton={!submitting}>
          <DialogHeader>
            <DialogTitle>确认领取这些需求？</DialogTitle>
            <DialogDescription className="tabular-nums">
              将创建包含 {formatErrandDisplayCount(totals.selectedRowCount)}{" "}
              行、
              {formatErrandDisplayCount(totals.selectedQuantity)}{" "}
              件商品的采购任务。 未选择的需求会继续留在大厅。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 rounded-lg border bg-muted/30 p-4 text-sm">
            <AmountRow label="预计商品金额" value={totals.productAmountCents} />
            <AmountRow
              label="跑腿费"
              value={totals.serviceFeeCents}
              valueClassName="text-service-fee"
            />
            <AmountRow
              label="预计合计"
              value={totals.totalAmountCents}
              emphasized
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={
                submitting || needsVerification || demandItems.length === 0
              }
              onClick={submitTask}
            >
              {submitting ? "接单中…" : "确认接单"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DemandGroupCard({
  group,
  selectionGroup,
  selectedIds,
  disabled: taskSubmitting = false,
  onSelectedIdsChange,
}: {
  group: ErrandDemandDetailGroup;
  selectionGroup: ErrandSelectionGroup;
  selectedIds: Set<string>;
  disabled?: boolean;
  onSelectedIdsChange: (ids: Set<string>) => void;
}) {
  const selectableIds = selectionGroup.requesters
    .filter((requester) => requester.errandDemandItemId && requester.updatedAt)
    .map((requester) => requester.errandDemandItemId);
  const allSelected =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedIds.has(id));
  const partiallySelected =
    !allSelected && selectableIds.some((id) => selectedIds.has(id));
  const product = group.productTemplate;
  const title = product.title;
  const productCheckboxId = `errand-product-${group.errandDemandId}-${product.id}`;

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="flex-row items-start gap-4">
        <ManagedImage
          src={product.mainImageUrl}
          alt={title}
          fit="contain"
          preview
          className="size-20 shrink-0 rounded-lg border"
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <CardTitle className="min-w-0 line-clamp-2 text-base">
              {title}
            </CardTitle>
            <label
              htmlFor={productCheckboxId}
              className={cn(
                "flex shrink-0 items-center gap-2 text-sm text-muted-foreground",
                selectableIds.length === 0 || taskSubmitting
                  ? "cursor-not-allowed opacity-50"
                  : "cursor-pointer",
              )}
            >
              <Checkbox
                id={productCheckboxId}
                aria-label={`全选${title}的需求`}
                checked={partiallySelected ? "indeterminate" : allSelected}
                disabled={selectableIds.length === 0 || taskSubmitting}
                onCheckedChange={() =>
                  onSelectedIdsChange(
                    toggleProductSelection(selectedIds, selectionGroup),
                  )
                }
              />
              全选
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge variant="secondary" className="tabular-nums">
              {formatErrandDisplayCount(group.quantity)} 件需求
            </Badge>
            <Badge variant="muted" className="tabular-nums">
              估算单价 {formatPrice(group.estimatedUnitPriceCents)}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-2 border-t pt-4">
        {group.requesters.map((requester, index) => {
          const id = requester.errandDemandItemId;
          const checkboxId = `errand-requester-${group.errandDemandId}-${product.id}-${index}`;
          const disabled = taskSubmitting || !id || !requester.updatedAt;
          const selected = selectedIds.has(id);
          const toggle = () => {
            if (!disabled) {
              onSelectedIdsChange(toggleRequesterSelection(selectedIds, id));
            }
          };

          return (
            <Field
              key={id || requester.requesterId}
              orientation="horizontal"
              data-disabled={disabled}
            >
              <FieldLabel
                htmlFor={checkboxId}
                className={cn(
                  "flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                  selected && "border-primary bg-primary/5",
                  disabled
                    ? "cursor-not-allowed bg-muted/40 text-muted-foreground"
                    : "cursor-pointer hover:bg-muted/30",
                )}
              >
                <Checkbox
                  id={checkboxId}
                  checked={selected}
                  disabled={disabled}
                  onCheckedChange={toggle}
                  aria-label={
                    requester.requesterName
                      ? `选择${requester.requesterName}的需求`
                      : "选择该商品需求"
                  }
                />
                <Avatar className="size-9">
                  {requester.requesterAvatarUrl ? (
                    <AvatarImage src={requester.requesterAvatarUrl} alt="" />
                  ) : null}
                  <AvatarFallback>
                    {requester.requesterName.trim() ? (
                      nameInitial(requester.requesterName)
                    ) : (
                      <RiUser3Line className="size-4" aria-hidden="true" />
                    )}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 font-normal">
                  {requester.requesterName ? (
                    <span className="block truncate text-sm font-medium">
                      {requester.requesterName}
                    </span>
                  ) : null}
                  <span className="mt-0.5 block truncate text-xs tabular-nums text-muted-foreground">
                    {formatErrandDisplayCount(requester.quantity)} 件 · 截止{" "}
                    {formatDeadline(requester.deadline)}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-medium tabular-nums text-service-fee">
                  跑腿费{" "}
                  {formatPrice(
                    requester.serviceFeePerUnitCents * requester.quantity,
                  )}
                </span>
              </FieldLabel>
            </Field>
          );
        })}
      </CardContent>
    </Card>
  );
}

function AmountRow({
  label,
  value,
  emphasized = false,
  valueClassName,
}: {
  label: string;
  value: number;
  emphasized?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "tabular-nums",
          emphasized ? "font-semibold text-primary" : "font-medium",
          valueClassName,
        )}
      >
        {formatPrice(value)}
      </span>
    </div>
  );
}

function nameInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}

const demandDeadlineFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDeadline(value: string | null): string {
  if (!value) return "未设置";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未设置";
  return demandDeadlineFormatter.format(date);
}

export function ErrandDemandDetail(
  props: Parameters<typeof ErrandDemandDetailContent>[0],
) {
  const rounds = props.details
    .flatMap((group) =>
      group.requesters.map(
        (requester) =>
          `${requester.errandDemandItemId}:${requester.demandLifecycleRound ?? "1"}`,
      ),
    )
    .sort()
    .join(",");
  return (
    <ErrandDemandDetailContent key={`${props.storeId}:${rounds}`} {...props} />
  );
}
