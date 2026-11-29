"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  mergeDistributingTaskItems,
  cancelTask,
  getDistributingTaskDetail,
  getErrandTaskBrief,
  saveDistributingAssignment,
  transitionToCollectingPayment,
  transitionToDistributing,
  updateActualPrice,
  type DataSource,
  type DistributingRequester,
  type DistributingTaskDetail,
  type DistributingTaskItem,
} from "@sast-shop/api";
import { formatPrice, parseYuanToCents } from "@sast-shop/domain";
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group";
import { Spinner } from "@workspace/ui/components/spinner";
import { useChecklistTransition } from "@workspace/ui/hooks/use-checklist-transition";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";

import { buildErrandTaskPaymentHref } from "@/lib/errand-task-route";
import {
  getDistributionQuantityAvailable,
  isDistributionItemComplete,
  isDistributionTaskComplete,
} from "@/lib/distribution-progress";

import { getStatusBadgeVariant, getStatusLabel } from "@/lib/order-filters";

import { ManagedImage } from "@/components/managed-image";
import { useTransactionAgreement } from "../transaction-agreement-provider";

type Confirmation = "start" | "finish" | "cancel" | null;
const moneyPattern = /^\d*(?:\.\d{0,2})?$/;

function DistributingTaskViewContent({
  dataSource,
  connectBaseUrl,
  detail,
  mode,
}: {
  dataSource: DataSource;
  connectBaseUrl?: string;
  detail: DistributingTaskDetail;
  mode: "pending_distributing" | "distributing";
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const pendingRef = useRef(false);
  const [items, setItems] = useState<DistributingTaskItem[]>(detail.items);
  const itemsRef = useRef(detail.items);
  const [taskUpdatedAt, setTaskUpdatedAt] = useState(detail.taskUpdatedAt);
  const [unverifiedTaskVersion, setUnverifiedTaskVersion] = useState<
    string | null | undefined
  >();
  const [unverifiedMutation, setUnverifiedMutation] = useState<{
    kind: "price" | "assignment";
    id: string;
    updatedAt: string | null;
    items: DistributingTaskItem[];
    requireNewVersion: boolean;
  } | null>(null);
  const taskNeedsVerification =
    unverifiedTaskVersion !== undefined &&
    compareUpdatedAt(taskUpdatedAt, unverifiedTaskVersion) <= 0;
  const mutationNeedsVerification =
    unverifiedMutation !== null &&
    (detail.items === unverifiedMutation.items ||
      compareUpdatedAt(
        unverifiedMutation.kind === "price"
          ? detail.items.find(
              (item) => item.errandTaskItemId === unverifiedMutation.id,
            )?.itemUpdatedAt
          : detail.items
              .flatMap((item) => item.requesters)
              .find(
                (requester) =>
                  requester.errandTaskAssignmentId === unverifiedMutation.id,
              )?.assignmentUpdatedAt,
        unverifiedMutation.updatedAt,
      ) < (unverifiedMutation.requireNewVersion ? 1 : 0));
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      detail.items.map((item) => [
        item.errandTaskItemId,
        item.actualUnitPriceCents != null
          ? formatYuan(item.actualUnitPriceCents)
          : "",
      ]),
    ),
  );
  const [assignmentDrafts, setAssignmentDrafts] = useState<
    Record<string, string>
  >(() =>
    Object.fromEntries(
      detail.items.flatMap((item) =>
        item.requesters.map((requester) => [
          requester.errandTaskAssignmentId,
          requester.distributedQuantity != null
            ? String(requester.distributedQuantity)
            : "",
        ]),
      ),
    ),
  );
  useEffect(() => {
    if (compareUpdatedAt(detail.taskUpdatedAt, taskUpdatedAt) >= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setItems((current) =>
        mergeDistributingTaskItems(
          current,
          detail.items,
          compareUpdatedAt(detail.taskUpdatedAt, taskUpdatedAt) > 0,
        ),
      );
      setAssignmentDrafts((current) => {
        const next = { ...current };
        for (const incomingItem of detail.items) {
          const priorItem = itemsRef.current.find(
            (item) => item.errandTaskItemId === incomingItem.errandTaskItemId,
          );
          for (const requester of incomingItem.requesters) {
            const prior = priorItem?.requesters.find(
              (candidate) =>
                candidate.errandTaskAssignmentId ===
                requester.errandTaskAssignmentId,
            );
            if (
              compareUpdatedAt(
                requester.assignmentUpdatedAt,
                prior?.assignmentUpdatedAt,
              ) > 0
            ) {
              next[requester.errandTaskAssignmentId] =
                requester.distributedQuantity === null
                  ? ""
                  : String(requester.distributedQuantity);
            }
          }
        }
        return next;
      });
    }
    setTaskUpdatedAt((current) =>
      latestUpdatedAt(current, detail.taskUpdatedAt),
    );
  }, [detail.items, detail.taskUpdatedAt, taskUpdatedAt]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const [packagingFee, setPackagingFee] = useState(
    formatYuan(detail.packagingFeeCents),
  );
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [priceItemId, setPriceItemId] = useState<string | null>(null);
  const [priceSubmitted, setPriceSubmitted] = useState(false);
  const {
    containerRef: checklistContainerRef,
    announcement: checklistAnnouncement,
    getItemProps,
    runTransition,
  } = useChecklistTransition();
  const priceItem = items.find((item) => item.errandTaskItemId === priceItemId);
  const actionsDisabled =
    pending ||
    pendingKeys.size > 0 ||
    taskNeedsVerification ||
    mutationNeedsVerification;
  const serviceOptions = {
    dataSource,
    connectBaseUrl,
    lifecycleRound: detail.lifecycleRound,
  };
  const requesters = useMemo(
    () => items.flatMap((item) => item.requesters),
    [items],
  );
  const processedCount = requesters.filter(isRequesterProcessed).length;
  const allProcessed = isDistributionTaskComplete(items);
  const distributionGroups =
    mode === "pending_distributing"
      ? [
          {
            key: "pricing",
            title: "待核价",
            items,
          },
        ]
      : [
          {
            key: "pending",
            title: "待分发",
            items: items.filter((item) => !isDistributionItemComplete(item)),
          },
          {
            key: "completed",
            title: "已分发",
            items: items.filter(isDistributionItemComplete),
          },
        ];
  const allPricesSaved = items
    .filter((item) => (item.purchasedQuantity ?? 0) > 0)
    .every((item) => item.actualUnitPriceCents !== null);
  const purchasedItemsCount = items.filter(
    (item) => (item.purchasedQuantity ?? 0) > 0,
  ).length;
  const pricedItemsCount = items.filter(
    (item) =>
      (item.purchasedQuantity ?? 0) > 0 && item.actualUnitPriceCents !== null,
  ).length;

  function updateRequesterAssignment(
    itemId: string,
    assignmentId: string,
    distributedQuantity: number,
    assignmentUpdatedAt: string | null,
  ) {
    const updated = itemsRef.current.map((item) =>
      item.errandTaskItemId !== itemId
        ? item
        : {
            ...item,
            requesters: item.requesters.map((requester) =>
              requester.errandTaskAssignmentId !== assignmentId
                ? requester
                : {
                    ...requester,
                    distributedQuantity:
                      distributedQuantity === -1 ? null : distributedQuantity,
                    assignmentUpdatedAt,
                  },
            ),
          },
    );
    itemsRef.current = updated;
    setItems(updated);
    setAssignmentDrafts((current) => ({
      ...current,
      [assignmentId]:
        distributedQuantity !== -1 ? String(distributedQuantity) : "",
    }));
  }

  function applyRefreshedDetail(refreshed: DistributingTaskDetail) {
    if (compareUpdatedAt(refreshed.taskUpdatedAt, taskUpdatedAt) < 0) return;
    const updated = mergeDistributingTaskItems(
      itemsRef.current,
      refreshed.items,
      compareUpdatedAt(refreshed.taskUpdatedAt, taskUpdatedAt) > 0,
    );
    itemsRef.current = updated;
    setItems(updated);
    setTaskUpdatedAt((current) =>
      latestUpdatedAt(current, refreshed.taskUpdatedAt),
    );
  }

  async function savePrice(item: DistributingTaskItem) {
    if (
      pendingRef.current ||
      taskNeedsVerification ||
      mutationNeedsVerification
    )
      return;
    const currentItem = itemsRef.current.find(
      (candidate) => candidate.errandTaskItemId === item.errandTaskItemId,
    );
    if (!currentItem || (currentItem.purchasedQuantity ?? 0) <= 0) return;
    const cents = parseCents(priceDrafts[item.errandTaskItemId] ?? "");
    if (cents === null) {
      setPriceSubmitted(true);
      return;
    }
    const key = `price-${item.errandTaskItemId}`;
    pendingRef.current = true;
    setPendingKeys((current) => new Set(current).add(key));
    try {
      await updateActualPrice(
        {
          errandTaskId: detail.taskId,
          errandTaskItemId: currentItem.errandTaskItemId,
          lifecycleRound: detail.lifecycleRound,
          actualUnitPriceCents: cents,
          itemUpdatedAt: currentItem.itemUpdatedAt,
        },
        serviceOptions,
      );
      const updated = itemsRef.current.map((candidate) =>
        candidate.errandTaskItemId === currentItem.errandTaskItemId
          ? { ...candidate, actualUnitPriceCents: cents }
          : candidate,
      );
      itemsRef.current = updated;
      setItems(updated);
      try {
        const refreshed = await getDistributingTaskDetail(
          detail.taskId,
          serviceOptions,
        );
        const refreshedItem = refreshed.items.find(
          (candidate) =>
            candidate.errandTaskItemId === currentItem.errandTaskItemId,
        );
        if (
          compareUpdatedAt(refreshed.taskUpdatedAt, taskUpdatedAt) < 0 ||
          compareUpdatedAt(
            refreshedItem?.itemUpdatedAt,
            currentItem.itemUpdatedAt,
          ) <= 0
        ) {
          throw new Error("商品单价版本未更新");
        }
        applyRefreshedDetail(refreshed);
        setPriceDrafts((current) => ({
          ...current,
          [currentItem.errandTaskItemId]: formatYuan(cents),
        }));
      } catch {
        setUnverifiedMutation({
          kind: "price",
          id: currentItem.errandTaskItemId,
          updatedAt: currentItem.itemUpdatedAt,
          items: detail.items,
          requireNewVersion: true,
        });
        toast.warning("价格已保存，但状态刷新失败，请重新进入任务");
        router.refresh();
      }
      setPriceItemId(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "价格保存失败，请刷新任务后重试",
      );
      setUnverifiedMutation({
        kind: "price",
        id: currentItem.errandTaskItemId,
        updatedAt: currentItem.itemUpdatedAt,
        items: detail.items,
        requireNewVersion: false,
      });
      setPriceItemId(null);
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPendingKeys((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  async function saveAssignment(
    item: DistributingTaskItem,
    requester: DistributingRequester,
    quantity: number,
  ) {
    if (
      pendingRef.current ||
      taskNeedsVerification ||
      mutationNeedsVerification
    )
      return;
    const currentItem = itemsRef.current.find(
      (candidate) => candidate.errandTaskItemId === item.errandTaskItemId,
    );
    const currentRequester = currentItem?.requesters.find(
      (candidate) =>
        candidate.errandTaskAssignmentId === requester.errandTaskAssignmentId,
    );
    if (!currentItem || !currentRequester) return;
    const available = getDistributionQuantityAvailable(
      currentItem,
      currentRequester.errandTaskAssignmentId,
    );
    if (
      quantity !== -1 &&
      (!Number.isInteger(quantity) || quantity < 0 || quantity > available)
    ) {
      toast.error(`分发数量应为 0 到 ${available}`);
      return;
    }
    const key = currentRequester.errandTaskAssignmentId;
    pendingRef.current = true;
    setPendingKeys((current) => new Set(current).add(key));
    try {
      const saved = await saveDistributingAssignment(
        {
          errandTaskItemId: currentItem.errandTaskItemId,
          lifecycleRound: detail.lifecycleRound,
          errandTaskAssignmentId: currentRequester.errandTaskAssignmentId,
          distributedQuantity: quantity,
          assignmentUpdatedAt: currentRequester.assignmentUpdatedAt,
        },
        serviceOptions,
      );
      let refreshedDetail: DistributingTaskDetail | null = null;
      let refreshFailed = false;
      try {
        const refreshed = await getDistributingTaskDetail(
          detail.taskId,
          serviceOptions,
        );
        const refreshedRequester = refreshed.items
          .flatMap((candidate) => candidate.requesters)
          .find(
            (candidate) =>
              candidate.errandTaskAssignmentId ===
              currentRequester.errandTaskAssignmentId,
          );
        const expectedVersion =
          saved.assignmentUpdatedAt ?? currentRequester.assignmentUpdatedAt;
        if (
          compareUpdatedAt(refreshed.taskUpdatedAt, taskUpdatedAt) < 0 ||
          compareUpdatedAt(
            refreshedRequester?.assignmentUpdatedAt,
            expectedVersion,
          ) < (saved.assignmentUpdatedAt ? 0 : 1)
        ) {
          throw new Error("分发结果版本未更新");
        }
        refreshedDetail = refreshed;
      } catch {
        refreshFailed = true;
      }

      const nextQuantity = quantity === -1 ? null : quantity;
      const wasComplete = isDistributionItemComplete(currentItem);
      const willBeComplete = isDistributionItemComplete({
        ...currentItem,
        requesters: currentItem.requesters.map((candidate) =>
          candidate.errandTaskAssignmentId !==
          currentRequester.errandTaskAssignmentId
            ? candidate
            : { ...candidate, distributedQuantity: nextQuantity },
        ),
      });
      const commitAssignment = () => {
        setPendingKeys((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        updateRequesterAssignment(
          currentItem.errandTaskItemId,
          currentRequester.errandTaskAssignmentId,
          quantity,
          saved.assignmentUpdatedAt ?? currentRequester.assignmentUpdatedAt,
        );
        if (refreshedDetail) {
          applyRefreshedDetail(refreshedDetail);
        } else if (refreshFailed) {
          setUnverifiedMutation({
            kind: "assignment",
            id: currentRequester.errandTaskAssignmentId,
            updatedAt:
              saved.assignmentUpdatedAt ?? currentRequester.assignmentUpdatedAt,
            items: detail.items,
            requireNewVersion: !saved.assignmentUpdatedAt,
          });
        }
      };
      if (wasComplete !== willBeComplete) {
        runTransition(commitAssignment, {
          activeItemId: currentItem.errandTaskItemId,
          itemCount: itemsRef.current.length,
          announcement: willBeComplete
            ? `已将${currentItem.title}移至已分发`
            : `已将${currentItem.title}移回待分发`,
        });
      } else {
        commitAssignment();
      }
      if (refreshFailed) {
        toast.warning("结果已保存，但状态刷新失败，请重新进入任务");
        router.refresh();
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "分发结果保存失败，请刷新后重试",
      );
      setUnverifiedMutation({
        kind: "assignment",
        id: currentRequester.errandTaskAssignmentId,
        updatedAt: currentRequester.assignmentUpdatedAt,
        items: detail.items,
        requireNewVersion: false,
      });
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPendingKeys((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  async function transition(action: Exclude<Confirmation, null>) {
    if (pendingRef.current || actionsDisabled) return;
    const packagingFeeCents =
      action === "start" ? parseCents(packagingFee) : null;
    if (action === "start") {
      if (!allPricesSaved) {
        toast.error("请先保存全部实际单价");
        return;
      }
      if (packagingFeeCents === null) {
        toast.error("请输入不超过两位小数的有效包装费");
        return;
      }
    }
    if (action === "finish" && !allProcessed) return;
    const attemptedVersion = taskUpdatedAt;
    if (!(await ensureAgreement(() => setConfirmation(null)))) return;
    if (
      pendingRef.current ||
      taskNeedsVerification ||
      mutationNeedsVerification
    )
      return;
    pendingRef.current = true;
    setPending(true);
    try {
      if (action === "start") {
        await transitionToDistributing(
          detail.taskId,
          packagingFeeCents!,
          attemptedVersion,
          serviceOptions,
        );
        toast.success("已进入分发阶段");
        setUnverifiedTaskVersion(attemptedVersion);
        router.refresh();
      } else if (action === "finish") {
        await transitionToCollectingPayment(
          detail.taskId,
          attemptedVersion,
          serviceOptions,
        );
        toast.success("已生成参与者账单");
        router.replace(buildErrandTaskPaymentHref(detail.taskId));
      } else {
        await cancelTask(detail.taskId, attemptedVersion, serviceOptions);
        toast.success("采购任务已取消，需求已回到待接单");
        router.replace("/orders?type=errand&view=captain");
      }
      setConfirmation(null);
    } catch (error) {
      setUnverifiedTaskVersion(attemptedVersion);
      setConfirmation(null);
      if (action === "finish") {
        try {
          const task = await getErrandTaskBrief(detail.taskId, serviceOptions);
          if (task?.status === "collecting_payment") {
            toast.error("账单生成异常，请刷新或联系处理");
            router.replace(
              `${buildErrandTaskPaymentHref(detail.taskId)}?notice=billing_generation_failed`,
            );
            return;
          }
        } catch {
          // Keep the original transition error as the user-facing result.
        }
      }
      toast.error(
        error instanceof Error
          ? error.message
          : "状态更新失败，请刷新任务后重试",
      );
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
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
            <Badge variant={getStatusBadgeVariant(mode)}>
              {getStatusLabel(mode)}
            </Badge>
            <span className="text-sm text-muted-foreground tabular-nums">
              {mode === "pending_distributing"
                ? `已核价 ${pricedItemsCount}/${purchasedItemsCount} 种`
                : `已记录 ${processedCount}/${requesters.length} 位`}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="destructive-text"
            size="sm"
            disabled={actionsDisabled}
            onClick={() => setConfirmation("cancel")}
          >
            取消采购任务
          </Button>
          {mode === "pending_distributing" ? (
            <Button
              onClick={() => setConfirmation("start")}
              disabled={
                actionsDisabled ||
                !allPricesSaved ||
                parseCents(packagingFee) === null
              }
            >
              <RiCheckboxCircleLine data-icon="inline-start" />
              确认价格并开始分发
            </Button>
          ) : (
            <Button
              disabled={!allProcessed || actionsDisabled}
              onClick={() => setConfirmation("finish")}
            >
              <RiCheckboxCircleLine data-icon="inline-start" />
              完成分发并生成账单
            </Button>
          )}
        </div>
      </section>

      {taskNeedsVerification || mutationNeedsVerification ? (
        <Alert role="status">
          <AlertTitle>任务状态待核实</AlertTitle>
          <AlertDescription>
            请重新进入任务查看最新结果后再操作。
          </AlertDescription>
        </Alert>
      ) : null}

      {mode === "pending_distributing" ? (
        <div className="space-y-1.5 border-b pb-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Field
              orientation="horizontal"
              data-invalid={parseCents(packagingFee) === null}
              className="w-auto items-center gap-2.5"
            >
              <FieldLabel
                htmlFor="packaging-fee"
                className="shrink-0 text-sm font-medium"
              >
                包装费
              </FieldLabel>
              <InputGroup className="w-40">
                <InputGroupAddon>
                  <InputGroupText>¥</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id="packaging-fee"
                  type="text"
                  inputMode="decimal"
                  className="tabular-nums"
                  disabled={actionsDisabled}
                  aria-invalid={parseCents(packagingFee) === null}
                  aria-describedby={
                    parseCents(packagingFee) === null
                      ? "packaging-fee-error"
                      : undefined
                  }
                  value={packagingFee}
                  onChange={(event) =>
                    moneyPattern.test(event.target.value) &&
                    setPackagingFee(event.target.value)
                  }
                />
              </InputGroup>
            </Field>
            <p className="text-xs text-muted-foreground">
              由实际分到商品的买家均摊（不含团长），按分向上取整
            </p>
          </div>
          {parseCents(packagingFee) === null ? (
            <FieldError id="packaging-fee-error">
              请输入不超过两位小数且未超出金额上限的包装费
            </FieldError>
          ) : null}
        </div>
      ) : null}

      <div
        ref={mode === "distributing" ? checklistContainerRef : undefined}
        className="space-y-6"
      >
        {mode === "distributing" ? (
          <p role="status" className="sr-only">
            {checklistAnnouncement}
          </p>
        ) : null}
        {distributionGroups
          .filter((group) => group.items.length > 0)
          .map((group) => (
            <section key={group.key} className="grid min-w-0 gap-3">
              <div className="flex items-baseline gap-2">
                <h2 className="text-sm font-semibold">{group.title}</h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {group.items.length} 种
                </span>
              </div>
              <div className="grid min-w-0 gap-3 2xl:grid-cols-2">
                {group.items.map((item) => (
                  <Collapsible
                    key={item.errandTaskItemId}
                    open={expandedItemId === item.errandTaskItemId}
                    onOpenChange={(open) =>
                      setExpandedItemId(open ? item.errandTaskItemId : null)
                    }
                    {...(mode === "distributing"
                      ? getItemProps(item.errandTaskItemId)
                      : {})}
                  >
                    <Card className="min-w-0 overflow-hidden">
                      <CardHeader className="flex-row items-center gap-3.5 p-3.5">
                        <ManagedImage
                          src={item.imageUrl}
                          alt={item.title}
                          fit="contain"
                          loading="eager"
                          className="size-14 shrink-0 rounded-md border"
                        />
                        <div className="min-w-0 flex-1">
                          <CardTitle className="truncate text-sm font-medium leading-5">
                            {item.title}
                          </CardTitle>
                          {item.description ? (
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                              {item.description}
                            </p>
                          ) : null}
                          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                            {mode === "pending_distributing"
                              ? `参考价 ${formatPrice(item.originUnitPriceCents)}`
                              : `实际 ${item.actualUnitPriceCents === null ? "待确认" : `${formatPrice(item.actualUnitPriceCents)}/件`}`}{" "}
                            {"·"} 实购 {item.purchasedQuantity ?? 0} 件
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {mode === "pending_distributing" ? (
                            item.purchasedQuantity == null ||
                            item.purchasedQuantity === 0 ? (
                              <Badge variant="neutral">未采购</Badge>
                            ) : (
                              <Button
                                type="button"
                                variant={
                                  item.actualUnitPriceCents === null
                                    ? "outline"
                                    : "plain"
                                }
                                size="sm"
                                className={cn(
                                  "tabular-nums",
                                  item.actualUnitPriceCents === null &&
                                    "border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary",
                                )}
                                aria-label={`修改${item.title}的单价`}
                                disabled={actionsDisabled}
                                onClick={() => {
                                  setPriceDrafts((current) => ({
                                    ...current,
                                    [item.errandTaskItemId]:
                                      item.actualUnitPriceCents === null
                                        ? ""
                                        : formatYuan(item.actualUnitPriceCents),
                                  }));
                                  setPriceSubmitted(false);
                                  setPriceItemId(item.errandTaskItemId);
                                }}
                              >
                                {item.actualUnitPriceCents === null
                                  ? "填写单价"
                                  : `实际 ${formatPrice(item.actualUnitPriceCents)}/件`}
                                <RiEditLine
                                  data-icon="inline-end"
                                  aria-hidden="true"
                                />
                              </Button>
                            )
                          ) : (
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {
                                item.requesters.filter(isRequesterProcessed)
                                  .length
                              }
                              /{item.requesters.length} 已处理
                            </span>
                          )}
                          {item.requesters.length > 0 ? (
                            <CollapsibleTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-controls={`distributing-item-${item.errandTaskItemId}`}
                                aria-expanded={
                                  expandedItemId === item.errandTaskItemId
                                }
                              >
                                {expandedItemId === item.errandTaskItemId
                                  ? "收起"
                                  : "展开"}
                              </Button>
                            </CollapsibleTrigger>
                          ) : null}
                        </div>
                      </CardHeader>
                    {item.requesters.length > 0 ? (
                      <CollapsibleContent
                        id={`distributing-item-${item.errandTaskItemId}`}
                      >
                        <CardContent className="grid gap-2 border-t pt-4">
                          {mode === "distributing"
                            ? item.requesters.map((requester) => (
                                <RequesterRow
                                  key={requester.errandTaskAssignmentId}
                                  requester={requester}
                                  maxQuantity={getDistributionQuantityAvailable(
                                    item,
                                    requester.errandTaskAssignmentId,
                                  )}
                                  draft={
                                    assignmentDrafts[
                                      requester.errandTaskAssignmentId
                                    ] ?? ""
                                  }
                                  busy={actionsDisabled}
                                  onDraftChange={(value) =>
                                    setAssignmentDrafts((current) => ({
                                      ...current,
                                      [requester.errandTaskAssignmentId]: value,
                                    }))
                                  }
                                  onSave={(quantity) =>
                                    void saveAssignment(
                                      item,
                                      requester,
                                      quantity,
                                    )
                                  }
                                />
                              ))
                            : item.requesters.map((requester) => (
                                <div
                                  key={requester.errandTaskAssignmentId}
                                  className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <Avatar className="size-8">
                                      <AvatarImage
                                        src={requester.purchaserAvatarUrl}
                                        alt={requester.purchaserName}
                                      />
                                      <AvatarFallback>
                                        {requester.purchaserName
                                          .trim()
                                          .slice(0, 1) || "用"}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="truncate font-medium">
                                      {requester.purchaserName}
                                    </span>
                                  </div>
                                  <span className="shrink-0 tabular-nums text-muted-foreground">
                                    需求 {requester.quantity} 件
                                  </span>
                                </div>
                              ))}
                        </CardContent>
                      </CollapsibleContent>
                    ) : null}
                  </Card>
                </Collapsible>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Dialog
        open={priceItem !== undefined}
        onOpenChange={(open) => {
          if (!open && !pendingRef.current) {
            setPriceItemId(null);
            setPriceSubmitted(false);
          }
        }}
      >
        <DialogContent showCloseButton={pendingKeys.size === 0}>
          <DialogHeader>
            <DialogTitle>修改单价</DialogTitle>
            <DialogDescription>
              {priceItem?.title} · 开始分发后无法修改
            </DialogDescription>
          </DialogHeader>
          {(() => {
            const priceDraft = priceItem
              ? (priceDrafts[priceItem.errandTaskItemId] ?? "")
              : "";
            const isPriceValid = parseCents(priceDraft) !== null;
            const showPriceError =
              !isPriceValid && (priceDraft.trim() !== "" || priceSubmitted);
            return (
              <form
                noValidate
                className="grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (priceItem) void savePrice(priceItem);
                }}
              >
                <Field data-invalid={showPriceError}>
                  <FieldLabel htmlFor="actual-price">实际单价</FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>
                      <InputGroupText>¥</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      id="actual-price"
                      autoFocus
                      type="text"
                      inputMode="decimal"
                      className="tabular-nums"
                      disabled={pendingKeys.size > 0}
                      aria-invalid={showPriceError}
                      aria-describedby={
                        showPriceError ? "actual-price-error" : undefined
                      }
                      value={priceDraft}
                      onChange={(event) => {
                        if (priceItem && moneyPattern.test(event.target.value)) {
                          setPriceSubmitted(false);
                          setPriceDrafts((current) => ({
                            ...current,
                            [priceItem.errandTaskItemId]: event.target.value,
                          }));
                        }
                      }}
                    />
                  </InputGroup>
                  {showPriceError ? (
                    <FieldError id="actual-price-error">
                      {priceDraft.trim() === ""
                        ? "请输入实际单价"
                        : "请输入不超过两位小数且未超出金额上限的单价"}
                    </FieldError>
                  ) : null}
                </Field>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pendingKeys.size > 0}
                    onClick={() => {
                      setPriceItemId(null);
                      setPriceSubmitted(false);
                    }}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      !priceItem ||
                      actionsDisabled ||
                      (priceDraft.trim() !== "" && !isPriceValid)
                    }
                  >
                    {pendingKeys.size > 0 ? <Spinner /> : null}保存单价
                  </Button>
                </DialogFooter>
              </form>
            );
          })()}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={confirmation !== null}
        title={
          confirmation === "start"
            ? "开始分发"
            : confirmation === "finish"
              ? "完成全部分发"
              : "取消采购任务"
        }
        description={
          confirmation === "start"
            ? `包装费总额为 ${formatPrice(parseCents(packagingFee) ?? 0)}，确认后进入逐人分发。`
            : confirmation === "finish"
              ? "系统将按实际价格、跑腿费与包装费生成参与者账单。"
              : "取消后任务不会继续进入收款，相关需求会回到待接单状态。"
        }
        confirmLabel={
          confirmation === "start"
            ? "开始分发"
            : confirmation === "finish"
              ? "完成分发"
              : "取消采购"
        }
        pending={pending}
        destructive={confirmation === "cancel"}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => confirmation && void transition(confirmation)}
      />
    </div>
  );
}

function RequesterRow({
  requester,
  maxQuantity,
  draft,
  busy,
  onDraftChange,
  onSave,
}: {
  requester: DistributingRequester;
  maxQuantity: number;
  draft: string;
  busy: boolean;
  onDraftChange: (value: string) => void;
  onSave: (quantity: number) => void;
}) {
  const processed = isRequesterProcessed(requester);
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border p-3">
      <div className="flex min-w-[10rem] flex-1 items-center gap-3">
        <Avatar className="size-9 shrink-0">
          <AvatarImage
            src={requester.purchaserAvatarUrl}
            alt={requester.purchaserName}
          />
          <AvatarFallback>
            {requester.purchaserName.trim().slice(0, 1) || "用"}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {requester.purchaserName}
          </p>
          <p className="text-xs tabular-nums text-muted-foreground">
            应分 {requester.quantity} 件 ·{" "}
            {processed
              ? requester.distributedQuantity === 0
                ? "不分发"
                : `已分 ${requester.distributedQuantity} 件`
              : "待处理"}
          </p>
        </div>
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
        <form
          className="flex shrink-0 items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim() !== "") onSave(Number(draft));
          }}
        >
          {!processed && maxQuantity > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onSave(Math.min(requester.quantity, maxQuantity))}
            >
              全分
            </Button>
          ) : null}
          {!processed ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onSave(0)}
            >
              不分
            </Button>
          ) : null}
          <Input
            className="w-16 tabular-nums"
            type="text"
            inputMode="numeric"
            value={draft}
            disabled={busy}
            onChange={(event) => onDraftChange(event.target.value)}
            aria-label={`${requester.purchaserName}分发数量`}
          />
          <Button
            size="sm"
            type="submit"
            disabled={
              busy ||
              draft.trim() === "" ||
              !Number.isInteger(Number(draft)) ||
              Number(draft) < 0 ||
              Number(draft) > maxQuantity
            }
          >
            {busy ? <Spinner /> : null}保存
          </Button>
        </form>
        {processed ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onSave(-1)}
          >
            撤销
          </Button>
        ) : null}
      </div>
    </div>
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
          <DialogDescription>{description}</DialogDescription>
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

function isRequesterProcessed(requester: DistributingRequester): boolean {
  return requester.distributedQuantity != null;
}

function formatYuan(cents: number): string {
  return cents === 0 ? "0" : (cents / 100).toFixed(2);
}

function parseCents(value: string): number | null {
  return parseYuanToCents(value);
}

export function DistributingTaskView(
  props: Parameters<typeof DistributingTaskViewContent>[0],
) {
  return (
    <DistributingTaskViewContent
      key={`${props.detail.taskId}:${props.detail.lifecycleRound ?? "1"}:${props.mode}`}
      {...props}
    />
  );
}
