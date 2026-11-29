"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiAlipayLine,
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiCheckboxCircleLine,
  RiWechatPayLine,
} from "@remixicon/react";
import {
  compareUpdatedAt,
  latestUpdatedAt,
  mergeCollectingPaymentBills,
  confirmBill,
  getErrandTaskBrief,
  transitionToCompleted,
  type CollectingPaymentBill,
  type CollectingPaymentDetail,
  type DataSource,
} from "@sast-shop/api";
import { formatPrice, getQuantityMismatchLabel } from "@sast-shop/domain";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { PaymentCodeHelp } from "@workspace/ui/components/payment-code-help";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Empty } from "@workspace/ui/components/empty";
import { Spinner } from "@workspace/ui/components/spinner";
import { useChecklistTransition } from "@workspace/ui/hooks/use-checklist-transition";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";

import { BrandIllustration } from "@/components/brand-illustration";
import { useTransactionAgreement } from "../transaction-agreement-provider";

function CollectingPaymentViewContent({
  dataSource,
  connectBaseUrl,
  detail,
  taskId,
  taskUpdatedAt,
  storeName,
  billingNotice = false,
}: {
  dataSource: DataSource;
  connectBaseUrl?: string;
  detail: CollectingPaymentDetail;
  taskId: string;
  taskUpdatedAt: string | null;
  storeName?: string;
  billingNotice?: boolean;
}) {
  const router = useRouter();
  const resolvedStoreName =
    storeName?.trim() ||
    ("storeName" in detail && typeof detail.storeName === "string"
      ? detail.storeName.trim()
      : "");
  const { ensureAgreement } = useTransactionAgreement();
  const confirmingRef = useRef(false);
  const completingRef = useRef(false);
  const [bills, setBills] = useState<CollectingPaymentBill[]>(detail.bills);
  const [taskVersion, setTaskVersion] = useState(
    latestUpdatedAt(taskUpdatedAt, detail.taskUpdatedAt),
  );
  const [unverifiedTaskVersion, setUnverifiedTaskVersion] = useState<
    string | null | undefined
  >();
  const [unverifiedBillVersions, setUnverifiedBillVersions] = useState<
    Record<string, string | null>
  >({});
  const taskNeedsVerification =
    unverifiedTaskVersion !== undefined &&
    compareUpdatedAt(taskVersion, unverifiedTaskVersion) <= 0;
  const billNeedsVerification = (bill: CollectingPaymentBill) => {
    const baseline = unverifiedBillVersions[collectingBillKey(bill)];
    return (
      Object.hasOwn(unverifiedBillVersions, collectingBillKey(bill)) &&
      compareUpdatedAt(bill.billUpdatedAt, baseline) <= 0
    );
  };
  useEffect(() => {
    const incomingVersion = latestUpdatedAt(
      taskUpdatedAt,
      detail.taskUpdatedAt,
    );
    if (compareUpdatedAt(incomingVersion, taskVersion) >= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBills((current) => mergeCollectingPaymentBills(current, detail.bills));
    }
    setTaskVersion((current) => latestUpdatedAt(current, incomingVersion));
  }, [detail.bills, detail.taskUpdatedAt, taskUpdatedAt, taskVersion]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [billToConfirm, setBillToConfirm] =
    useState<CollectingPaymentBill | null>(null);
  const currentBillToConfirm = billToConfirm
    ? (bills.find(
        (bill) => collectingBillKey(bill) === collectingBillKey(billToConfirm),
      ) ?? null)
    : null;
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [expandedBillKey, setExpandedBillKey] = useState<string | null>(null);
  const {
    containerRef: checklistContainerRef,
    announcement: checklistAnnouncement,
    getItemProps,
    runTransition,
  } = useChecklistTransition();
  const confirmedCount = bills.filter(
    (bill) => bill.paymentStatus === "confirmed",
  ).length;
  const totalCount = bills.length;
  const allConfirmed =
    totalCount > 0 &&
    bills.every(
      (bill) =>
        bill.paymentStatus === "confirmed" && !billNeedsVerification(bill),
    );
  const totalAmount = bills.reduce(
    (total, bill) => total + bill.totalAmountCents,
    0,
  );
  const serviceOptions = {
    dataSource,
    connectBaseUrl,
    lifecycleRound: detail.lifecycleRound,
  };
  const abnormalBills = bills.filter(
    (bill) =>
      bill.paymentStatus === "closed" || bill.paymentStatus === "unknown",
  );
  const billGroups = [
    {
      key: "pending_confirmation",
      title: "待确认",
      bills: bills.filter(
        (bill) => bill.paymentStatus === "pending_confirmation",
      ),
    },
    {
      key: "pending",
      title: "未支付",
      bills: bills.filter((bill) => bill.paymentStatus === "pending"),
    },
    {
      key: "confirmed",
      title: "已收款",
      bills: bills.filter((bill) => bill.paymentStatus === "confirmed"),
    },
  ];

  async function confirmPayment(bill: CollectingPaymentBill) {
    if (
      bill.paymentStatus !== "pending_confirmation" ||
      billNeedsVerification(bill) ||
      taskNeedsVerification ||
      completingRef.current
    )
      return;
    if (!bill.billId || !bill.billUpdatedAt || confirmingRef.current) {
      if (!bill.billId || !bill.billUpdatedAt)
        toast.error("账单版本信息缺失，请刷新任务");
      return;
    }
    if (!(await ensureAgreement(() => setBillToConfirm(null)))) return;
    if (
      confirmingRef.current ||
      completingRef.current ||
      taskNeedsVerification ||
      billNeedsVerification(bill)
    )
      return;
    confirmingRef.current = true;
    setConfirmingId(bill.requesterId);
    try {
      const updatedBill = await confirmBill(
        {
          billId: bill.billId,
          lifecycleRound: bill.billLifecycleRound,
          updatedAt: bill.billUpdatedAt,
        },
        serviceOptions,
      );
      runTransition(
        () => {
          setConfirmingId(null);
          setBills((current) =>
            current.map((candidate) =>
              collectingBillKey(candidate) === collectingBillKey(bill)
                ? {
                    ...candidate,
                    paymentStatus: "confirmed",
                    billUpdatedAt: latestUpdatedAt(
                      candidate.billUpdatedAt,
                      updatedBill.updatedAt,
                    ),
                  }
                : candidate,
            ),
          );
          setBillToConfirm(null);
        },
        {
          activeItemId: collectingBillKey(bill),
          itemCount: bills.length,
          announcement: `已将${bill.requesterName}的账单移至已收款`,
        },
      );
      toast.success("已确认到账");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "确认收款失败，请刷新账单后重试",
      );
      setUnverifiedBillVersions((current) => ({
        ...current,
        [collectingBillKey(bill)]: bill.billUpdatedAt,
      }));
      setBillToConfirm(null);
      router.refresh();
    } finally {
      confirmingRef.current = false;
      setConfirmingId(null);
    }
  }

  async function completeTask() {
    if (
      !allConfirmed ||
      completingRef.current ||
      confirmingRef.current ||
      taskNeedsVerification
    )
      return;
    if (!(await ensureAgreement(() => setCompleteOpen(false)))) return;
    if (completingRef.current || confirmingRef.current || taskNeedsVerification)
      return;
    completingRef.current = true;
    setCompleting(true);
    let attemptedTransition = false;
    let attemptedVersion = taskVersion;
    try {
      const latestTask = await getErrandTaskBrief(taskId, serviceOptions);
      if (
        latestTask &&
        (latestTask.lifecycleRound ?? "1") !== (detail.lifecycleRound ?? "1")
      ) {
        toast.error("任务处理轮次已变化，请刷新并核对后再操作");
        router.refresh();
        return;
      }
      setTaskVersion((current) =>
        latestUpdatedAt(current, latestTask?.updatedAt ?? null),
      );
      if (latestTask?.status === "completed") {
        toast.success("订单已完成");
        setCompleteOpen(false);
        router.replace("/orders?type=errand&view=captain");
        return;
      }
      if (latestTask?.status === "collecting_payment") {
        attemptedVersion = latestTask.updatedAt ?? taskVersion;
        attemptedTransition = true;
        await transitionToCompleted(taskId, attemptedVersion, serviceOptions);
        toast.success("订单已完成");
        setCompleteOpen(false);
        router.replace("/orders?type=errand&view=captain");
        return;
      }
      toast.error("任务状态已变化，请刷新后重试");
      setCompleteOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "订单完成失败，请刷新账单后重试",
      );
      if (attemptedTransition) setUnverifiedTaskVersion(attemptedVersion);
      setCompleteOpen(false);
      router.refresh();
    } finally {
      completingRef.current = false;
      setCompleting(false);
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
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">支付核对</h1>
            {resolvedStoreName ? (
              <span className="truncate text-sm text-muted-foreground">
                {resolvedStoreName}
              </span>
            ) : null}
            {bills.length > 0 ? (
              <p className="text-sm text-muted-foreground tabular-nums">
                {totalCount} 笔 · 合计{" "}
                <span className="font-semibold text-primary">
                  {formatPrice(totalAmount)}
                </span>{" "}
                · {confirmedCount}/{totalCount} 人已收款
              </p>
            ) : null}
          </div>
        </div>
        {bills.length > 0 ? (
          <Button
            disabled={
              !allConfirmed || taskNeedsVerification || confirmingId !== null
            }
            onClick={() => setCompleteOpen(true)}
          >
            <RiCheckboxCircleLine data-icon="inline-start" aria-hidden="true" />
            订单完成
          </Button>
        ) : null}
      </section>

      {billingNotice ? (
        <Alert>
          <AlertTitle>账单生成异常</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>请刷新账单并核对；若仍未生成，请联系处理。</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => router.refresh()}
            >
              刷新账单
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {taskNeedsVerification || bills.some(billNeedsVerification) ? (
        <Alert>
          <AlertTitle>收款状态待核实</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>请刷新账单并核对最新状态后再操作。</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => router.refresh()}
            >
              刷新账单
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <div ref={checklistContainerRef} className="space-y-6">
        <p role="status" className="sr-only">
          {checklistAnnouncement}
        </p>
        {billGroups
          .filter((group) => group.bills.length > 0)
          .map((group) => (
            <section key={group.key} className="space-y-3">
              <div className="flex items-baseline gap-2">
                <h2 className="text-sm font-semibold">{group.title}</h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {group.bills.length} 笔
                </span>
              </div>
              <div className="grid min-w-0 gap-3 xl:grid-cols-2">
                {group.bills.map((bill) => {
                  const billKey = collectingBillKey(bill);
                  return (
                    <BillCard
                      key={billKey}
                      bill={bill}
                      expanded={expandedBillKey === billKey}
                      confirming={confirmingId === bill.requesterId}
                      confirmDisabled={
                        taskNeedsVerification ||
                        billNeedsVerification(bill) ||
                        completing ||
                        confirmingId !== null
                      }
                      transitionProps={getItemProps(billKey)}
                      onToggle={() =>
                        setExpandedBillKey((current) =>
                          current === billKey ? null : billKey,
                        )
                      }
                      onConfirm={() => setBillToConfirm(bill)}
                      onRefresh={() => router.refresh()}
                    />
                  );
                })}
              </div>
            </section>
          ))}
      </div>

      {abnormalBills.length ? (
        <Alert>
          <AlertTitle>异常账单</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {abnormalBills
                .map(
                  (bill) =>
                    bill.requesterName || bill.billNo || bill.requesterId,
                )
                .join("、")}
              的账单状态不计入订单完成进度，请刷新后核对。
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => router.refresh()}
            >
              刷新账单
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {bills.length === 0 ? (
        <Empty
          illustration={<BrandIllustration name="orders" size={112} />}
          title="暂无账单"
          description="账单尚未生成，可以刷新后重试。"
          action={
            !billingNotice ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => router.refresh()}
              >
                刷新账单
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <Dialog
        open={completeOpen}
        onOpenChange={(open) => !completing && setCompleteOpen(open)}
      >
        <DialogContent showCloseButton={!completing}>
          <DialogHeader>
            <DialogTitle>订单完成</DialogTitle>
            <DialogDescription className="tabular-nums">
              {confirmedCount}/{totalCount} 人已确认到账。完成后不可继续修改。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={completing}
              onClick={() => setCompleteOpen(false)}
            >
              返回检查
            </Button>
            <Button
              disabled={completing || !allConfirmed || taskNeedsVerification}
              onClick={completeTask}
            >
              {completing ? <Spinner /> : null}订单完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={currentBillToConfirm !== null}
        onOpenChange={(open) =>
          !open && !confirmingRef.current && setBillToConfirm(null)
        }
      >
        <DialogContent showCloseButton={confirmingId === null}>
          <DialogHeader>
            <DialogTitle>确认这笔款项已到账？</DialogTitle>
            <DialogDescription>
              这是不可逆的财务确认，请与实际收款记录逐项核对。
            </DialogDescription>
          </DialogHeader>
          {currentBillToConfirm ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
              <dt className="text-muted-foreground">付款人</dt>
              <dd className="truncate text-right font-medium">
                {currentBillToConfirm.requesterName}
              </dd>
              <dt className="text-muted-foreground">金额</dt>
              <dd className="text-right font-semibold tabular-nums text-primary">
                {formatPrice(currentBillToConfirm.totalAmountCents)}
              </dd>
              {currentBillToConfirm.billNo ? (
                <>
                  <dt className="text-muted-foreground">账单号</dt>
                  <dd className="truncate text-right font-mono text-xs tabular-nums">
                    {currentBillToConfirm.billNo}
                  </dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">支付平台</dt>
              <dd className="text-right">
                <PaymentChannelDisplay
                  channel={currentBillToConfirm.paymentChannel}
                />
              </dd>
              {currentBillToConfirm.serialNumber ? (
                <>
                  <dt className="text-muted-foreground">支付流水号</dt>
                  <dd className="break-all text-right font-mono text-xs tabular-nums">
                    {currentBillToConfirm.serialNumber}
                  </dd>
                </>
              ) : null}
              {currentBillToConfirm.verifyCode ? (
                <>
                  <dt className="flex items-center gap-1 whitespace-nowrap text-muted-foreground">
                    付款标识码
                    <PaymentCodeHelp />
                  </dt>
                  <dd className="text-right font-mono font-semibold tabular-nums tracking-widest">
                    {currentBillToConfirm.verifyCode}
                  </dd>
                </>
              ) : null}
            </dl>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={confirmingId !== null}
              onClick={() => setBillToConfirm(null)}
            >
              返回检查
            </Button>
            <Button
              disabled={
                !currentBillToConfirm ||
                confirmingId !== null ||
                taskNeedsVerification ||
                (currentBillToConfirm &&
                  billNeedsVerification(currentBillToConfirm))
              }
              onClick={() =>
                currentBillToConfirm &&
                void confirmPayment(currentBillToConfirm)
              }
            >
              {confirmingId !== null ? <Spinner /> : null}确认收款
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatPaymentChannel(
  channel: CollectingPaymentBill["paymentChannel"],
): string {
  if (channel === "wechat") return "微信支付";
  if (channel === "alipay") return "支付宝";
  return "未提供";
}

function PaymentChannelDisplay({
  channel,
}: {
  channel: CollectingPaymentBill["paymentChannel"];
}) {
  return (
    <span className="inline-flex items-center gap-1">
      {channel === "wechat" ? (
        <RiWechatPayLine aria-hidden="true" className="size-4 text-[#07c160]" />
      ) : channel === "alipay" ? (
        <RiAlipayLine aria-hidden="true" className="size-4 text-[#1677ff]" />
      ) : null}
      {formatPaymentChannel(channel)}
    </span>
  );
}

function PaymentItemBreakdown({
  item,
}: {
  item: CollectingPaymentBill["items"][number];
}) {
  const mismatchLabel = getQuantityMismatchLabel(item);

  return (
    <div className="space-y-2.5 border-b pb-3 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium">{item.title}</p>
        {mismatchLabel ? (
          <Badge variant="warning" className="shrink-0">
            {mismatchLabel}
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-muted-foreground">
        <span>需求 {item.requiredQuantity}</span>
        <span>采购 {item.purchasedQuantity}</span>
        <span>分发 {item.distributedQuantity}</span>
        <span>单价 {formatPrice(item.actualUnitPriceCents)}</span>
      </div>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm tabular-nums">
        <dt className="text-muted-foreground">商品金额</dt>
        <dd className="text-right">{formatPrice(item.productAmountCents)}</dd>
        <dt className="text-muted-foreground">跑腿费</dt>
        <dd className="text-right">
          {formatPrice(item.serviceFeeAmountCents)}
        </dd>
        {item.packagingFeeShareCents > 0 ? (
          <>
            <dt className="text-muted-foreground">包装费分摊</dt>
            <dd className="text-right">
              {formatPrice(item.packagingFeeShareCents)}
            </dd>
          </>
        ) : null}
        <dt className="font-medium">小计</dt>
        <dd className="text-right font-semibold">
          {formatPrice(item.subtotalCents)}
        </dd>
      </dl>
      {item.nonPurchaseReason ? (
        <p className="rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground">
          未采购原因：{item.nonPurchaseReason}
        </p>
      ) : null}
    </div>
  );
}

function BillCard({
  bill,
  expanded,
  confirming,
  confirmDisabled,
  transitionProps,
  onToggle,
  onConfirm,
  onRefresh,
}: {
  bill: CollectingPaymentBill;
  expanded: boolean;
  confirming: boolean;
  confirmDisabled: boolean;
  transitionProps: {
    "data-checklist-item": string;
    style: CSSProperties;
  };
  onToggle: () => void;
  onConfirm: () => void;
  onRefresh: () => void;
}) {
  const detailsId = `collecting-bill-${bill.billId || bill.requesterId}`;
  return (
    <Collapsible
      open={expanded}
      onOpenChange={() => onToggle()}
      {...transitionProps}
    >
      <Card className="min-w-0 overflow-hidden">
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-10">
              <AvatarImage
                src={bill.requesterAvatarUrl}
                alt={bill.requesterName}
              />
              <AvatarFallback>
                {bill.requesterName.trim().slice(0, 1) || "用"}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <CardTitle className="truncate text-base">
                {bill.requesterName || bill.billNo || "待核对账单"}
              </CardTitle>
              {bill.billNo || bill.billId ? (
                <p className="mt-1 truncate font-mono text-xs tabular-nums text-muted-foreground">
                  {bill.billNo || bill.billId}
                </p>
              ) : null}
              {bill.paymentStatus === "pending_confirmation" &&
              bill.verifyCode ? (
                <p className="mt-1 font-mono text-xs font-semibold tracking-widest tabular-nums text-foreground">
                  标识码 {bill.verifyCode}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
            <PaymentStatusBadge status={bill.paymentStatus} />
            <p className="text-lg font-semibold tabular-nums text-primary">
              {formatPrice(bill.totalAmountCents)}
            </p>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mr-2 h-7 px-2 text-xs text-muted-foreground"
                aria-controls={detailsId}
                aria-expanded={expanded}
              >
                {expanded ? "收起明细" : "查看明细"}
                <RiArrowDownSLine
                  data-icon="inline-end"
                  aria-hidden="true"
                  className={cn(
                    "transition-transform duration-200 motion-reduce:transition-none",
                    expanded && "rotate-180",
                  )}
                />
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>
        <CollapsibleContent id={detailsId}>
          <CardContent className="grid gap-3 border-t pt-4">
            <div className="grid gap-3">
              {bill.items.map((item) => (
                <PaymentItemBreakdown
                  key={item.errandDemandItemId}
                  item={item}
                />
              ))}
            </div>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t pt-3 text-sm tabular-nums">
              {bill.paymentStatus !== "pending" || bill.paymentChannel ? (
                <>
                  <dt className="text-muted-foreground">支付平台</dt>
                  <dd className="text-right">
                    <PaymentChannelDisplay channel={bill.paymentChannel} />
                  </dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">商品费</dt>
              <dd className="text-right">
                {formatPrice(bill.productAmountCents)}
              </dd>
              <dt className="text-muted-foreground">跑腿费</dt>
              <dd className="text-right">
                {formatPrice(bill.serviceFeeAmountCents)}
              </dd>
              {bill.packagingFeeShareCents > 0 ? (
                <>
                  <dt className="text-muted-foreground">包装费</dt>
                  <dd className="text-right">
                    {formatPrice(bill.packagingFeeShareCents)}
                  </dd>
                </>
              ) : null}
            </dl>
          </CardContent>
        </CollapsibleContent>
        {bill.paymentStatus === "pending_confirmation" ? (
          <CardContent className="flex flex-col gap-2 border-t pt-3">
            <Button
              type="button"
              className="w-full"
              disabled={
                confirmDisabled ||
                confirming ||
                !bill.billId ||
                !bill.billUpdatedAt
              }
              onClick={onConfirm}
            >
              {confirming ? <Spinner /> : null}确认收款
            </Button>
            {!bill.billId || !bill.billUpdatedAt ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={onRefresh}
              >
                刷新账单
              </Button>
            ) : null}
          </CardContent>
        ) : null}
      </Card>
    </Collapsible>
  );
}

function PaymentStatusBadge({
  status,
}: {
  status: CollectingPaymentBill["paymentStatus"];
}) {
  if (status === "pending_confirmation")
    return <Badge variant="attention">待确认</Badge>;
  if (status === "pending") return <Badge variant="payment">未支付</Badge>;
  if (status === "confirmed") return <Badge variant="success">已收款</Badge>;
  if (status === "closed") return <Badge variant="neutral">已关闭</Badge>;
  return <Badge variant="neutral">状态异常</Badge>;
}

export function CollectingPaymentView(
  props: Parameters<typeof CollectingPaymentViewContent>[0],
) {
  return (
    <CollectingPaymentViewContent
      key={`${props.detail.taskId}:${props.detail.lifecycleRound ?? "1"}`}
      {...props}
    />
  );
}

function collectingBillKey(bill: CollectingPaymentBill) {
  return `${bill.billId ?? bill.requesterId}:${bill.billLifecycleRound ?? "1"}`;
}
