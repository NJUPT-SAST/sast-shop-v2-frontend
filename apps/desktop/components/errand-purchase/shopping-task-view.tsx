"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiCheckboxCircleLine,
  RiEditLine,
} from "@remixicon/react";
import {
  compareUpdatedAt,
  latestUpdatedAt,
  mergeShoppingTaskItems,
  cancelTask,
  getShoppingTaskDetail,
  saveShoppingTaskItem,
  transitionToPendingDistributing,
  type DataSource,
  type ShoppingTaskDetail,
  type ShoppingTaskItem,
} from "@sast-shop/api";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Card } from "@workspace/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { useChecklistTransition } from "@workspace/ui/hooks/use-checklist-transition";
import { toast } from "sonner";

import { ManagedImage } from "@/components/managed-image";

import { getStatusBadgeVariant, getStatusLabel } from "@/lib/order-filters";
import { useTransactionAgreement } from "../transaction-agreement-provider";

type DialogState =
  | { type: "none" }
  | { type: "edit"; item: ShoppingTaskItem }
  | { type: "complete" }
  | { type: "cancel" };

const shoppingDeadlineFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatDeadline(deadline?: string | null): string {
  if (!deadline) return "";
  const d = new Date(deadline);
  if (isNaN(d.getTime())) return "";
  const parts = shoppingDeadlineFormatter.formatToParts(d);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "";
  return `${month}月${day}日 ${hour}:${minute}`;
}

function ShoppingTaskViewContent({
  dataSource,
  connectBaseUrl,
  detail,
  taskUpdatedAt,
}: {
  dataSource: DataSource;
  connectBaseUrl?: string;
  detail: ShoppingTaskDetail;
  taskUpdatedAt: string | null;
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const pendingRef = useRef(false);
  const [items, setItems] = useState<ShoppingTaskItem[]>(detail.taskItems);
  const [taskVersion, setTaskVersion] = useState(
    latestUpdatedAt(taskUpdatedAt, detail.taskUpdatedAt),
  );
  const [unverifiedTaskVersion, setUnverifiedTaskVersion] = useState<
    string | null | undefined
  >();
  const [unverifiedItem, setUnverifiedItem] = useState<{
    id: string;
    updatedAt: string;
    taskItems: ShoppingTaskItem[];
    requireNewVersion: boolean;
  } | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ type: "none" });
  const [pending, setPending] = useState(false);
  const {
    containerRef: checklistContainerRef,
    announcement: checklistAnnouncement,
    getItemProps,
    runTransition,
  } = useChecklistTransition();
  const refreshedUnverifiedItem = unverifiedItem
    ? detail.taskItems.find((item) => item.id === unverifiedItem.id)
    : undefined;
  const currentUnverifiedItem = unverifiedItem
    ? items.find((item) => item.id === unverifiedItem.id)
    : undefined;
  const itemNeedsVerification =
    unverifiedItem !== null &&
    (unverifiedItem.taskItems === detail.taskItems ||
      !refreshedUnverifiedItem?.updatedAt ||
      !currentUnverifiedItem?.updatedAt ||
      compareUpdatedAt(
        refreshedUnverifiedItem.updatedAt,
        unverifiedItem.updatedAt,
      ) < (unverifiedItem.requireNewVersion ? 1 : 0) ||
      compareUpdatedAt(
        currentUnverifiedItem.updatedAt,
        refreshedUnverifiedItem.updatedAt,
      ) < 0);
  const taskNeedsVerification =
    unverifiedTaskVersion !== undefined &&
    compareUpdatedAt(taskVersion, unverifiedTaskVersion) <= 0;
  useEffect(() => {
    const incomingVersion = latestUpdatedAt(
      taskUpdatedAt,
      detail.taskUpdatedAt,
    );
    if (compareUpdatedAt(incomingVersion, taskVersion) >= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setItems((current) =>
        mergeShoppingTaskItems(
          current,
          detail.taskItems,
          compareUpdatedAt(incomingVersion, taskVersion) > 0,
        ),
      );
    }
    setTaskVersion((current) => latestUpdatedAt(current, incomingVersion));
  }, [detail.taskItems, detail.taskUpdatedAt, taskUpdatedAt, taskVersion]);
  const serviceOptions = {
    dataSource,
    connectBaseUrl,
    lifecycleRound: detail.lifecycleRound,
  };
  const processedCount = items.filter(
    (item) => item.purchasedQuantity !== null,
  ).length;
  const pendingItems = items.filter((item) => item.purchasedQuantity === null);
  const processedItems = items.filter(
    (item) => item.purchasedQuantity !== null,
  );
  const purchasedItems = processedItems.filter(
    (item) => (item.purchasedQuantity ?? 0) > 0,
  );
  const purchasedQuantity = purchasedItems.reduce(
    (total, item) => total + (item.purchasedQuantity ?? 0),
    0,
  );
  const allProcessed = processedCount === items.length && items.length > 0;
  const actionsDisabled =
    pending || taskNeedsVerification || itemNeedsVerification;

  async function saveItem(
    item: ShoppingTaskItem,
    purchasedQuantity: number,
    nonPurchaseReason?: string,
  ) {
    if (pendingRef.current || taskNeedsVerification || itemNeedsVerification)
      return;
    if (!item.updatedAt) {
      toast.error("商品状态待核实，请重新进入任务后再操作");
      return;
    }
    const baseUpdatedAt = item.updatedAt;
    pendingRef.current = true;
    setPending(true);
    try {
      const result = await saveShoppingTaskItem(
        {
          errandTaskId: detail.taskId,
          errandTaskItemId: item.id,
          lifecycleRound: detail.lifecycleRound,
          purchasedQuantity,
          nonPurchaseReason:
            purchasedQuantity === 0 ? nonPurchaseReason?.trim() || null : null,
          itemUpdatedAt: item.updatedAt,
        },
        serviceOptions,
      );
      const nextPurchasedQuantity =
        purchasedQuantity === -1 ? null : purchasedQuantity;
      let refreshedDetail: ShoppingTaskDetail | null = null;
      let refreshFailed = false;
      try {
        const refreshed = await getShoppingTaskDetail(
          detail.taskId,
          serviceOptions,
        );
        if (
          (refreshed.lifecycleRound ?? "1") !== (detail.lifecycleRound ?? "1")
        ) {
          router.refresh();
          return;
        }
        const refreshedItem = refreshed.taskItems.find(
          (candidate) => candidate.id === item.id,
        );
        const expectedVersion = result.itemUpdatedAt ?? item.updatedAt;
        const versionDifference = compareUpdatedAt(
          refreshedItem?.updatedAt,
          expectedVersion,
        );
        if (
          compareUpdatedAt(refreshed.taskUpdatedAt, taskVersion) < 0 ||
          versionDifference < (result.itemUpdatedAt ? 0 : 1)
        ) {
          throw new Error("采购结果版本未更新");
        }
        refreshedDetail = refreshed;
      } catch {
        refreshFailed = true;
      }

      const wasProcessed = item.purchasedQuantity !== null;
      const willBeProcessed = nextPurchasedQuantity !== null;
      const commitItem = () => {
        setPending(false);
        setItems((current) => {
          const locallyUpdated = current.map((candidate) =>
            candidate.id === item.id
              ? {
                  ...candidate,
                  purchasedQuantity: nextPurchasedQuantity,
                  nonPurchaseReason:
                    purchasedQuantity === 0
                      ? nonPurchaseReason?.trim() || null
                      : null,
                  updatedAt: result.itemUpdatedAt,
                }
              : candidate,
          );
          if (refreshedDetail) {
            return mergeShoppingTaskItems(
              locallyUpdated,
              refreshedDetail.taskItems,
              compareUpdatedAt(refreshedDetail.taskUpdatedAt, taskVersion) > 0,
            );
          }
          return locallyUpdated;
        });
        if (refreshedDetail) {
          setTaskVersion((current) =>
            latestUpdatedAt(current, refreshedDetail.taskUpdatedAt),
          );
        } else if (refreshFailed) {
          setUnverifiedItem({
            id: item.id,
            updatedAt: result.itemUpdatedAt ?? baseUpdatedAt,
            taskItems: detail.taskItems,
            requireNewVersion: !result.itemUpdatedAt,
          });
        }
        setDialog({ type: "none" });
      };
      if (wasProcessed !== willBeProcessed) {
        runTransition(commitItem, {
          activeItemId: item.id,
          itemCount: items.length,
          announcement: willBeProcessed
            ? `已将${item.productTitle}移至已处理`
            : `已将${item.productTitle}移回待处理`,
        });
      } else {
        commitItem();
      }
      if (refreshFailed) {
        toast.warning("结果已保存，但状态刷新失败，请重新进入任务");
        router.refresh();
      }
      toast.success(
        purchasedQuantity === -1 ? "已撤销采购结果" : "采购结果已保存",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "保存失败，请稍后再试",
      );
      setUnverifiedItem({
        id: item.id,
        updatedAt: item.updatedAt,
        taskItems: detail.taskItems,
        requireNewVersion: false,
      });
      setDialog({ type: "none" });
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function completeShopping() {
    if (!allProcessed || pendingRef.current || actionsDisabled) return;
    const attemptedVersion = taskVersion;
    if (!(await ensureAgreement(() => setDialog({ type: "none" })))) return;
    if (pendingRef.current || taskNeedsVerification || itemNeedsVerification)
      return;
    pendingRef.current = true;
    setPending(true);
    try {
      await transitionToPendingDistributing(
        detail.taskId,
        attemptedVersion,
        serviceOptions,
      );
      setDialog({ type: "none" });
      setUnverifiedTaskVersion(attemptedVersion);
      toast.success("采购阶段已完成");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "状态更新失败，请刷新任务后重试",
      );
      setUnverifiedTaskVersion(attemptedVersion);
      setDialog({ type: "none" });
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function cancelShopping() {
    if (pendingRef.current || actionsDisabled) return;
    const attemptedVersion = taskVersion;
    if (!(await ensureAgreement(() => setDialog({ type: "none" })))) return;
    if (pendingRef.current || taskNeedsVerification || itemNeedsVerification)
      return;
    pendingRef.current = true;
    setPending(true);
    try {
      await cancelTask(detail.taskId, attemptedVersion, serviceOptions);
      toast.success("采购任务已取消，需求已回到待接单");
      router.push("/orders?type=errand&view=captain");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "取消失败，请刷新任务后重试",
      );
      setUnverifiedTaskVersion(attemptedVersion);
      setDialog({ type: "none" });
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  function renderItemGroup(title: string, groupItems: ShoppingTaskItem[]) {
    if (groupItems.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {groupItems.length} 种
          </span>
        </div>
        <div className="grid min-w-0 gap-3 xl:grid-cols-2">
          {groupItems.map((item) => (
            <ShoppingItemCard
              key={item.id}
              item={item}
              disabled={actionsDisabled}
              dimmed={taskNeedsVerification || itemNeedsVerification}
              transitionProps={getItemProps(item.id)}
              onToggle={() =>
                void saveItem(
                  item,
                  item.purchasedQuantity === null ? item.requiredQuantity : -1,
                )
              }
              onEdit={() => setDialog({ type: "edit", item })}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="min-w-0">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2.5 mb-1.5 text-muted-foreground"
          >
            <Link href="/orders?type=errand&view=captain">
              <RiArrowLeftLine data-icon="inline-start" />
              返回任务列表
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              {detail.storeName}
            </h1>
            <Badge variant={getStatusBadgeVariant("shopping")}>
              {getStatusLabel("shopping")}
            </Badge>
            <span className="text-sm text-muted-foreground tabular-nums">
              已记录 {processedCount}/{items.length} 种
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="destructive-text"
            size="sm"
            disabled={actionsDisabled}
            onClick={() => setDialog({ type: "cancel" })}
          >
            取消采购任务
          </Button>
          <Button
            disabled={!allProcessed || actionsDisabled}
            onClick={() => setDialog({ type: "complete" })}
          >
            <RiCheckboxCircleLine data-icon="inline-start" />
            完成采购阶段
          </Button>
        </div>
      </section>

      {taskNeedsVerification || itemNeedsVerification ? (
        <Alert role="status">
          <AlertTitle>任务状态待核实</AlertTitle>
          <AlertDescription>
            请重新进入任务查看最新结果后再操作。
          </AlertDescription>
        </Alert>
      ) : null}

      <div ref={checklistContainerRef} className="space-y-6">
        <p role="status" className="sr-only">
          {checklistAnnouncement}
        </p>
        {renderItemGroup("待处理", pendingItems)}
        {renderItemGroup("已处理", processedItems)}
      </div>

      <Dialog
        open={dialog.type === "edit"}
        onOpenChange={(open) =>
          !open && !pending && setDialog({ type: "none" })
        }
      >
        <DialogContent showCloseButton={!pending}>
          <DialogHeader>
            <DialogTitle>记录采购</DialogTitle>
            <DialogDescription className="tabular-nums">
              {dialog.type === "edit"
                ? `${dialog.item.productTitle} · 需求 ${dialog.item.requiredQuantity} 件`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {dialog.type === "edit" ? (
            <PurchaseQuantityForm
              key={`${dialog.item.id}-${dialog.item.updatedAt}`}
              item={dialog.item}
              saving={pending}
              disabled={actionsDisabled}
              onClose={() => setDialog({ type: "none" })}
              onSave={saveItem}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={dialog.type === "complete"}
        title="完成采购"
        description={`已记录 ${processedCount} 种，实际采购 ${purchasedItems.length} 种、${purchasedQuantity} 件。完成后进入实际价格与分发设置。`}
        confirmLabel="完成采购"
        pending={pending}
        onCancel={() => setDialog({ type: "none" })}
        onConfirm={completeShopping}
      />
      <ConfirmationDialog
        open={dialog.type === "cancel"}
        title="取消采购任务"
        description="取消后该任务不会继续分发和收款，相关需求会回到待接单状态。"
        confirmLabel="取消采购"
        pending={pending}
        destructive
        onCancel={() => setDialog({ type: "none" })}
        onConfirm={cancelShopping}
      />
    </div>
  );
}

function ShoppingItemCard({
  item,
  disabled,
  dimmed,
  transitionProps,
  onToggle,
  onEdit,
}: {
  item: ShoppingTaskItem;
  disabled: boolean;
  dimmed: boolean;
  transitionProps: {
    "data-checklist-item": string;
    style: CSSProperties;
  };
  onToggle: () => void;
  onEdit: () => void;
}) {
  const checkboxId = useId();
  const recorded = item.purchasedQuantity !== null;
  const isUnpurchased = item.purchasedQuantity === 0;
  const isPartial =
    recorded && !isUnpurchased && item.purchasedQuantity !== item.requiredQuantity;

  return (
    <Card
      className="min-w-0 transition-colors hover:border-input"
      {...transitionProps}
    >
      <div className="flex items-center gap-2 p-2.5">
        <FieldLabel
          htmlFor={checkboxId}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center"
        >
          <Checkbox
            id={checkboxId}
            className={dimmed ? undefined : "disabled:opacity-100"}
            checked={
              item.purchasedQuantity === item.requiredQuantity
                ? true
                : recorded
                  ? "indeterminate"
                  : false
            }
            disabled={disabled}
            onCheckedChange={onToggle}
            aria-label={`将${item.productTitle}${recorded ? "恢复为待采购" : "记为全部购买"}`}
          />
        </FieldLabel>
        <button
          type="button"
          className={`flex min-w-0 flex-1 items-center gap-3 rounded-md px-1 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring ${dimmed ? "disabled:opacity-50" : ""}`}
          aria-label={`${recorded ? "修改" : "记录"}${item.productTitle}的采购结果`}
          disabled={disabled}
          onClick={onEdit}
        >
          <ManagedImage
            src={item.productImageUrl}
            alt={item.productTitle}
            fit="contain"
            loading="eager"
            className="size-12 shrink-0 rounded-md border"
          />
          <span className="min-w-0 flex-1">
            <span className="block line-clamp-2 text-sm font-medium leading-5 text-foreground">
              {item.productTitle}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
              {isUnpurchased ? (
                <span className="text-destructive">
                  未购买
                  {item.nonPurchaseReason ? ` · ${item.nonPurchaseReason}` : ""}
                </span>
              ) : isPartial ? (
                <span className="text-foreground">
                  部分购买 {item.purchasedQuantity}/{item.requiredQuantity} 件
                </span>
              ) : recorded ? (
                <span>
                  实购 {item.purchasedQuantity}/{item.requiredQuantity} 件
                </span>
              ) : (
                <span>需求 {item.requiredQuantity} 件</span>
              )}
              {item.deadline ? (
                <span>· 截止 {formatDeadline(item.deadline)}</span>
              ) : null}
            </span>
          </span>
          <RiEditLine
            className="mr-1 size-4 shrink-0 text-muted-foreground/70"
            aria-hidden="true"
          />
        </button>
      </div>
    </Card>
  );
}

function PurchaseQuantityForm({
  item,
  saving,
  disabled,
  onClose,
  onSave,
}: {
  item: ShoppingTaskItem;
  saving: boolean;
  disabled: boolean;
  onClose: () => void;
  onSave: (item: ShoppingTaskItem, quantity: number, reason?: string) => void;
}) {
  const [quantity, setQuantity] = useState(
    String(item.purchasedQuantity ?? item.requiredQuantity),
  );
  const [reason, setReason] = useState(item.nonPurchaseReason ?? "");
  const parsed = Number(quantity);
  const valid =
    /^\d+$/.test(quantity.trim()) &&
    Number.isSafeInteger(parsed) &&
    parsed >= 0 &&
    parsed <= item.requiredQuantity;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || !valid || !item.updatedAt) return;
    onSave(item, parsed, parsed === 0 ? reason.trim() : undefined);
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field data-invalid={!valid}>
        <FieldLabel htmlFor="purchase-quantity">实购数量</FieldLabel>
        <InputGroup>
          <InputGroupInput
            id="purchase-quantity"
            autoFocus
            inputMode="numeric"
            autoComplete="off"
            className="tabular-nums"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            aria-invalid={!valid}
            disabled={disabled}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupText>件</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
        {valid ? (
          <FieldDescription>填 0 表示不购买</FieldDescription>
        ) : (
          <FieldError>请输入0至{item.requiredQuantity}之间的整数</FieldError>
        )}
      </Field>
      {valid && parsed === 0 ? (
        <Field>
          <FieldLabel htmlFor="purchase-reason">不购买原因（可选）</FieldLabel>
          <Textarea
            id="purchase-reason"
            maxLength={15}
            rows={2}
            placeholder="最多 15 字"
            value={reason}
            onChange={(event) => setReason(event.target.value.slice(0, 15))}
            disabled={disabled}
          />
        </Field>
      ) : null}
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={onClose}
        >
          取消
        </Button>
        <Button type="submit" disabled={disabled || !valid || !item.updatedAt}>
          {saving ? "保存中" : "保存采购结果"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  destructive = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  pending: boolean;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !pending && onCancel()}
    >
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="tabular-nums">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onCancel}>
            返回检查
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? <Spinner /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ShoppingTaskView(
  props: Parameters<typeof ShoppingTaskViewContent>[0],
) {
  return (
    <ShoppingTaskViewContent
      key={`${props.detail.taskId}:${props.detail.lifecycleRound ?? "1"}`}
      {...props}
    />
  );
}
