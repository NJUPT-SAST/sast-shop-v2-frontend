"use client";

import { waitForDrawerHistoryCleanup } from "@workspace/ui/lib/drawer-history";

import { useEffect, useRef, useState } from "react";
import { useMobileRouter as useRouter } from "@/components/mobile-navigation-feedback";
import {
  RiAlipayLine,
  RiArrowDownSLine,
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import { Empty } from "@workspace/ui/components/empty";
import { BrandIllustration } from "@/components/brand-illustration";
import { PaymentCodeHelp } from "@workspace/ui/components/payment-code-help";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@workspace/ui/components/responsive-dialog";
import { useChecklistTransition } from "@workspace/ui/hooks/use-checklist-transition";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";

import { MobileFixedFooter } from "@/components/mobile-fixed-footer";
import { useTransactionAgreement } from "@/components/transaction-agreement-provider";

export type CollectingPaymentViewProps = {
  dataSource: DataSource;
  connectBaseUrl: string;
  detail: CollectingPaymentDetail;
  taskId: string;
  taskUpdatedAt: string | null;
  storeName?: string;
  billingNotice?: boolean;
};

type DialogState =
  | { type: "none" }
  | { type: "confirm_bill"; bill: CollectingPaymentBill }
  | { type: "confirm_complete" };

function getStatusBadge(status: CollectingPaymentBill["paymentStatus"]) {
  switch (status) {
    case "pending_confirmation":
      return (
        <Badge variant="attention" className="shrink-0">
          待确认
        </Badge>
      );
    case "pending":
      return (
        <Badge variant="payment" className="shrink-0">
          未支付
        </Badge>
      );
    case "confirmed":
      return (
        <Badge variant="success" className="shrink-0">
          已收款
        </Badge>
      );
    case "closed":
      return (
        <Badge variant="neutral" className="shrink-0">
          已关闭
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral" className="shrink-0">
          状态异常
        </Badge>
      );
  }
}

function PaymentItemBreakdown({
  item,
}: {
  item: CollectingPaymentBill["items"][number];
}) {
  const mismatchLabel = getQuantityMismatchLabel(item);

  return (
    <div className="border-b pb-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium">{item.title}</p>
        {mismatchLabel ? (
          <Badge variant="warning" className="shrink-0">
            {mismatchLabel}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        需求 {item.requiredQuantity} 件 · 采购 {item.purchasedQuantity} 件 ·
        分发 {item.distributedQuantity} 件
      </p>
      <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-sm tabular-nums">
        <dt className="text-muted-foreground">实际单价</dt>
        <dd className="text-right">{formatPrice(item.actualUnitPriceCents)}</dd>
        <dt className="text-muted-foreground">商品金额</dt>
        <dd className="text-right">{formatPrice(item.productAmountCents)}</dd>
        <dt className="text-muted-foreground">跑腿费</dt>
        <dd className="text-right">
          {formatPrice(item.serviceFeeAmountCents)}
        </dd>
        <dt className="text-muted-foreground">包装费分摊</dt>
        <dd className="text-right">
          {formatPrice(item.packagingFeeShareCents)}
        </dd>
        <dt className="font-medium">小计</dt>
        <dd className="text-right font-semibold">
          {formatPrice(item.subtotalCents)}
        </dd>
      </dl>
      {item.nonPurchaseReason ? (
        <p className="mt-3 rounded-md border border-[var(--badge-warning-border)] bg-[var(--badge-warning)] px-3 py-2 text-xs text-[var(--badge-warning-foreground)]">
          未采购原因：{item.nonPurchaseReason}
        </p>
      ) : null}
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

function CollectingPaymentViewContent({
  dataSource,
  connectBaseUrl,
  detail,
  taskId,
  taskUpdatedAt,
  storeName,
  billingNotice = false,
}: CollectingPaymentViewProps) {
  const router = useRouter();
  const resolvedStoreName =
    storeName?.trim() ||
    ("storeName" in detail && typeof detail.storeName === "string"
      ? detail.storeName.trim()
      : "");
  const { ensureAgreement } = useTransactionAgreement();
  const submittingRef = useRef(false);
  const confirmingRef = useRef(false);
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
  const [expandedBillKey, setExpandedBillKey] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ type: "none" });
  const [submitting, setSubmitting] = useState(false);
  const [confirmingBillId, setConfirmingBillId] = useState<string | null>(null);
  const {
    containerRef: checklistContainerRef,
    announcement: checklistAnnouncement,
    getItemProps,
    runTransition,
  } = useChecklistTransition();
  const billToConfirm =
    dialog.type === "confirm_bill"
      ? (bills.find(
          (bill) => collectingBillKey(bill) === collectingBillKey(dialog.bill),
        ) ?? null)
      : null;

  const serviceOptions = {
    dataSource,
    connectBaseUrl,
    lifecycleRound: detail.lifecycleRound,
  };

  const pendingConfirmation = bills.filter(
    (b) => b.paymentStatus === "pending_confirmation",
  );
  const unpaid = bills.filter((b) => b.paymentStatus === "pending");
  const confirmed = bills.filter((b) => b.paymentStatus === "confirmed");
  const abnormalBills = bills.filter(
    (b) => b.paymentStatus === "closed" || b.paymentStatus === "unknown",
  );

  const confirmedCount = confirmed.length;
  const totalCount = bills.length;
  const allConfirmed =
    totalCount > 0 && bills.every((b) => b.paymentStatus === "confirmed");

  const updateBill = (
    sourceBill: CollectingPaymentBill,
    status: CollectingPaymentBill["paymentStatus"],
    updatedAt: string | null,
  ) => {
    setBills((prev) =>
      prev.map((b) =>
        collectingBillKey(b) === collectingBillKey(sourceBill)
          ? {
              ...b,
              paymentStatus: status,
              billUpdatedAt: latestUpdatedAt(b.billUpdatedAt, updatedAt),
            }
          : b,
      ),
    );
  };

  const handleConfirmBill = async (bill: CollectingPaymentBill) => {
    if (
      bill.paymentStatus !== "pending_confirmation" ||
      billNeedsVerification(bill) ||
      taskNeedsVerification
    ) {
      return;
    }
    if (!bill.billId) {
      toast.error("账单 ID 不存在");
      return;
    }
    if (!bill.billUpdatedAt) {
      toast.error("账单状态已过期，请刷新后重试");
      return;
    }
    if (confirmingRef.current || submittingRef.current) {
      toast.info("正在处理，请稍候");
      return;
    }
    if (!(await ensureAgreement(() => setDialog({ type: "none" })))) {
      return;
    }
    if (confirmingRef.current || submittingRef.current) {
      return;
    }
    confirmingRef.current = true;
    setConfirmingBillId(bill.requesterId);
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
          setConfirmingBillId(null);
          updateBill(bill, "confirmed", updatedBill.updatedAt);
          setDialog({ type: "none" });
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
        error instanceof Error ? error.message : "确认收款失败，请稍后再试",
      );
      setUnverifiedBillVersions((current) => ({
        ...current,
        [collectingBillKey(bill)]: bill.billUpdatedAt,
      }));
      setDialog({ type: "none" });
      router.refresh();
    } finally {
      confirmingRef.current = false;
      setConfirmingBillId(null);
    }
  };

  const handleComplete = async () => {
    if (
      !allConfirmed ||
      taskNeedsVerification ||
      submittingRef.current ||
      confirmingRef.current
    ) {
      return;
    }
    if (!(await ensureAgreement(() => setDialog({ type: "none" })))) {
      return;
    }
    if (submittingRef.current || confirmingRef.current) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    let attemptedTransition = false;
    let attemptedVersion = taskVersion;
    try {
      const latestTask = await getErrandTaskBrief(taskId, serviceOptions);
      if (
        latestTask &&
        (latestTask.lifecycleRound ?? "1") !== (detail.lifecycleRound ?? "1")
      ) {
        toast.error("任务处理轮次已变化，请刷新并核对后再操作");
        setDialog({ type: "none" });
        setSubmitting(false);
        router.refresh();
        return;
      }
      setTaskVersion((current) =>
        latestUpdatedAt(current, latestTask?.updatedAt ?? null),
      );
      if (latestTask?.status === "completed") {
        setDialog({ type: "none" });
        await waitForDrawerHistoryCleanup();
        router.replace("/orders?type=errand&view=captain");
        return;
      }
      if (latestTask?.status === "collecting_payment") {
        attemptedVersion = latestTask.updatedAt ?? taskVersion;
        attemptedTransition = true;
        await transitionToCompleted(taskId, attemptedVersion, serviceOptions);
        setDialog({ type: "none" });
        await waitForDrawerHistoryCleanup();
        router.replace("/orders?type=errand&view=captain");
        return;
      }
      toast.error("任务状态已变化，请刷新后重试");
      setDialog({ type: "none" });
      setSubmitting(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "订单完成失败，请刷新账单后重试",
      );
      if (attemptedTransition) setUnverifiedTaskVersion(attemptedVersion);
      setDialog({ type: "none" });
      setSubmitting(false);
      router.refresh();
    } finally {
      submittingRef.current = false;
    }
  };

  const renderBillSection = (list: CollectingPaymentBill[], title: string) => {
    if (list.length === 0) return null;
    return (
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            {list.length} 位买家
          </span>
        </div>
        <div className="flex flex-col gap-3">
          {list.map((bill) => {
            const expandKey = collectingBillKey(bill);
            const isExpanded = expandedBillKey === expandKey;
            const detailId = `payment-bill-${bill.billId ?? bill.requesterId}`;
            return (
              <Collapsible
                key={expandKey}
                open={isExpanded}
                onOpenChange={(open) =>
                  setExpandedBillKey(open ? expandKey : null)
                }
                className="rounded-lg border bg-card overflow-hidden"
                {...getItemProps(expandKey)}
              >
                <CollapsibleTrigger
                  type="button"
                  aria-controls={detailId}
                  className="flex w-full cursor-pointer items-center gap-3 p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <Avatar className="size-10 shrink-0">
                    <AvatarImage
                      src={bill.requesterAvatarUrl}
                      alt={bill.requesterName}
                    />
                    <AvatarFallback className="text-sm">
                      {Array.from(bill.requesterName)[0] || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {bill.requesterName}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-primary">
                      {formatPrice(bill.totalAmountCents)}
                    </p>
                    {bill.paymentStatus === "pending_confirmation" &&
                    bill.verifyCode ? (
                      <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums tracking-widest">
                        标识码 {bill.verifyCode}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {getStatusBadge(bill.paymentStatus)}
                    <RiArrowDownSLine
                      aria-hidden="true"
                      className={cn(
                        "size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                        isExpanded && "rotate-180",
                      )}
                    />
                  </div>
                </CollapsibleTrigger>

                <CollapsibleContent id={detailId}>
                  <div className="border-t px-3 pb-3">
                    <div className="mt-3 flex flex-col gap-3 tabular-nums">
                      {bill.items.map((item) => (
                        <PaymentItemBreakdown
                          key={item.errandDemandItemId}
                          item={item}
                        />
                      ))}
                      <div className="mt-1 flex flex-col gap-1 pt-2 text-sm">
                        {bill.paymentStatus !== "pending" ||
                        bill.paymentChannel ? (
                          <div className="flex justify-between gap-3">
                            <span className="text-muted-foreground">
                              支付平台
                            </span>
                            <PaymentChannelDisplay
                              channel={bill.paymentChannel}
                            />
                          </div>
                        ) : null}
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">商品费</span>
                          <span>{formatPrice(bill.productAmountCents)}</span>
                        </div>
                        {bill.serviceFeeAmountCents > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              跑腿费
                            </span>
                            <span>
                              {formatPrice(bill.serviceFeeAmountCents)}
                            </span>
                          </div>
                        )}
                        {bill.packagingFeeShareCents > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              包装费
                            </span>
                            <span>
                              {formatPrice(bill.packagingFeeShareCents)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between font-semibold">
                          <span>合计</span>
                          <span className="text-primary">
                            {formatPrice(bill.totalAmountCents)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CollapsibleContent>

                {bill.paymentStatus === "pending_confirmation" && (
                  <div className="border-t px-3 py-2.5">
                    <Button
                      type="button"
                      size="touch"
                      className="w-full"
                      onClick={() => setDialog({ type: "confirm_bill", bill })}
                      disabled={
                        confirmingBillId !== null ||
                        submitting ||
                        taskNeedsVerification ||
                        billNeedsVerification(bill) ||
                        !bill.billId ||
                        !bill.billUpdatedAt
                      }
                    >
                      {confirmingBillId === bill.requesterId
                        ? "处理中"
                        : "确认收款"}
                    </Button>
                    {!bill.billId || !bill.billUpdatedAt ? (
                      <Button
                        type="button"
                        size="touch"
                        variant="outline"
                        className="mt-2 w-full"
                        onClick={() => router.refresh()}
                      >
                        刷新账单
                      </Button>
                    ) : null}
                  </div>
                )}
              </Collapsible>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-5 pt-4 pb-0">
      <section className="flex flex-col gap-0.5">
        <h1 className="text-lg font-semibold leading-7">支付核对</h1>
        {resolvedStoreName ? (
          <p className="truncate text-sm text-muted-foreground">
            {resolvedStoreName}
          </p>
        ) : null}
      </section>

      {taskNeedsVerification ||
      bills.some(
        (bill) =>
          bill.paymentStatus === "pending_confirmation" &&
          billNeedsVerification(bill),
      ) ? (
        <Alert>
          <AlertTitle>任务状态待核实</AlertTitle>
          <AlertDescription>
            请重新进入任务查看最新账单后再操作。
          </AlertDescription>
        </Alert>
      ) : null}

      {billingNotice ? (
        <Alert>
          <AlertTitle>账单生成异常</AlertTitle>
          <AlertDescription>
            请刷新账单并核对；若仍未生成，请联系处理。
          </AlertDescription>
          <Button
            type="button"
            size="touch"
            variant="outline"
            className="mt-2"
            onClick={() => router.refresh()}
          >
            刷新账单
          </Button>
        </Alert>
      ) : null}

      <div ref={checklistContainerRef} className="flex flex-col gap-5">
        <p role="status" className="sr-only">
          {checklistAnnouncement}
        </p>
        {renderBillSection(pendingConfirmation, "待确认")}
        {renderBillSection(unpaid, "未支付")}
        {renderBillSection(confirmed, "已收款")}
      </div>

      {abnormalBills.length ? (
        <Alert>
          <AlertTitle>异常账单</AlertTitle>
          <AlertDescription>
            {abnormalBills
              .map(
                (bill) => bill.requesterName || bill.billNo || bill.requesterId,
              )
              .join("、")}
            的账单状态不计入订单完成进度，请刷新后核对。
          </AlertDescription>
          <Button
            type="button"
            size="touch"
            variant="outline"
            className="mt-2"
            onClick={() => router.refresh()}
          >
            刷新账单
          </Button>
        </Alert>
      ) : null}

      {bills.length === 0 && (
        <Empty
          className="my-auto"
          illustration={<BrandIllustration name="orders" size={112} />}
          title="暂无账单"
          description="账单尚未生成，可以刷新后重试。"
          action={
            !billingNotice && (
              <Button
                type="button"
                size="touch"
                variant="outline"
                onClick={() => router.refresh()}
              >
                刷新账单
              </Button>
            )
          }
        />
      )}

      {bills.length > 0 ? (
        <MobileFixedFooter>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">账单处理进度</p>
            <p className="text-sm font-semibold tabular-nums">
              {confirmedCount}/{totalCount} 人已收款
            </p>
          </div>
          <Button
            type="button"
            disabled={
              !allConfirmed ||
              confirmingBillId !== null ||
              submitting ||
              taskNeedsVerification
            }
            className="h-12 flex-1"
            onClick={() => setDialog({ type: "confirm_complete" })}
          >
            订单完成
          </Button>
        </MobileFixedFooter>
      ) : null}

      <ResponsiveDialog
        forceDrawer
        dismissible={confirmingBillId === null}
        open={billToConfirm !== null}
        onOpenChange={(open) => {
          if (!open && !confirmingRef.current) setDialog({ type: "none" });
        }}
      >
        <ResponsiveDialogContent
          className="sm:mx-auto sm:max-w-sm"
          showCloseButton={confirmingBillId === null}
        >
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>确认这笔款项已到账？</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              这是不可逆的财务确认，请与实际收款记录逐项核对。
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <div
            data-vaul-no-drag
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-2"
          >
            {billToConfirm ? (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
                <dt className="text-muted-foreground">付款人</dt>
                <dd className="truncate text-right font-medium">
                  {billToConfirm.requesterName}
                </dd>
                <dt className="text-muted-foreground">金额</dt>
                <dd className="text-right font-semibold tabular-nums text-primary">
                  {formatPrice(billToConfirm.totalAmountCents)}
                </dd>
                {billToConfirm.billNo ? (
                  <>
                    <dt className="text-muted-foreground">账单号</dt>
                    <dd className="truncate text-right font-mono text-xs tabular-nums">
                      {billToConfirm.billNo}
                    </dd>
                  </>
                ) : null}
                <dt className="text-muted-foreground">支付平台</dt>
                <dd className="text-right">
                  <PaymentChannelDisplay
                    channel={billToConfirm.paymentChannel}
                  />
                </dd>
                {billToConfirm.serialNumber ? (
                  <>
                    <dt className="text-muted-foreground">支付流水号</dt>
                    <dd className="break-all text-right font-mono text-xs tabular-nums">
                      {billToConfirm.serialNumber}
                    </dd>
                  </>
                ) : null}
                {billToConfirm.verifyCode ? (
                  <>
                    <dt className="flex items-center gap-1 whitespace-nowrap text-muted-foreground">
                      付款标识码
                      <PaymentCodeHelp presentation="drawer" />
                    </dt>
                    <dd className="text-right font-mono font-semibold tabular-nums tracking-widest">
                      {billToConfirm.verifyCode}
                    </dd>
                  </>
                ) : null}
              </dl>
            ) : null}
          </div>
          <ResponsiveDialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={confirmingBillId !== null}
              onClick={() => setDialog({ type: "none" })}
            >
              返回检查
            </Button>
            <Button
              type="button"
              disabled={
                !billToConfirm ||
                confirmingBillId !== null ||
                taskNeedsVerification ||
                (billToConfirm !== null && billNeedsVerification(billToConfirm))
              }
              onClick={() =>
                billToConfirm && void handleConfirmBill(billToConfirm)
              }
            >
              {confirmingBillId !== null ? "确认中" : "确认收款"}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <ResponsiveDialog
        forceDrawer
        dismissible={!submitting}
        open={dialog.type === "confirm_complete"}
        onOpenChange={(open) => {
          if (!open && !submitting) setDialog({ type: "none" });
        }}
      >
        <ResponsiveDialogContent className="sm:mx-auto sm:max-w-sm">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>确认订单完成</ResponsiveDialogTitle>
            <ResponsiveDialogDescription className="tabular-nums">
              {confirmedCount}/{totalCount} 人已确认到账。完成后不可继续修改。
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setDialog({ type: "none" })}
            >
              返回
            </Button>
            <Button
              type="button"
              disabled={submitting || !allConfirmed || taskNeedsVerification}
              onClick={() => void handleComplete()}
            >
              {submitting ? "处理中" : "订单完成"}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </div>
  );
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
