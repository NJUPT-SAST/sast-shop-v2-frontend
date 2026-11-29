"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiAlipayFill,
  RiAlipayLine,
  RiArrowLeftLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiWechatPayFill,
  RiWechatPayLine,
} from "@remixicon/react";
import {
  cancelSpotOrder,
  completeSpotOrder,
  confirmBill,
  getBill,
  getSpotOrderDetail,
  listPaymentQrCodes,
  payBill,
  supplementBillSerialNumber,
  type DataSource,
  type PaymentBill,
  type PaymentQrChannel,
  type SpotOrder,
} from "@sast-shop/api";
import { formatPrice } from "@sast-shop/domain";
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
import { CopyButton } from "@workspace/ui/components/copy-button";
import { PaymentCodeHelp } from "@workspace/ui/components/payment-code-help";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Separator } from "@workspace/ui/components/separator";
import { Spinner } from "@workspace/ui/components/spinner";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";

import { getStatusBadgeVariant } from "@/lib/order-filters";
import {
  getSpotOrderStatusLabel,
  reconcileSpotOrderUpdate,
  resolveSpotOrderActions,
  type SpotOrderView,
} from "@/lib/spot-orders";
import { readDefaultPaymentPlatform } from "@/lib/payment-preferences";
import { ManagedImage } from "./managed-image";
import { LarkContactButton } from "./lark-contact-button";
import { useTransactionAgreement } from "./transaction-agreement-provider";

type ConfirmationAction = "cancel" | "complete" | "confirm" | null;

function SpotOrderDetailContent({
  dataSource,
  connectBaseUrl,
  order,
  view,
  returnTo,
}: {
  dataSource: DataSource;
  connectBaseUrl: string;
  order: SpotOrder;
  view: SpotOrderView;
  returnTo: string;
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const [currentOrder, setCurrentOrder] = useState(order);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmationAction>(null);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const [serialNumber, setSerialNumber] = useState("");
  const [pending, setPending] = useState(false);
  const [unverifiedPaymentVersion, setUnverifiedPaymentVersion] = useState<
    string | null
  >(null);
  const [unverifiedSupplementVersion, setUnverifiedSupplementVersion] =
    useState<string | null>(null);
  const [unverifiedLifecycleVersion, setUnverifiedLifecycleVersion] = useState<
    string | null
  >(null);
  const pendingRef = useRef(false);
  const resolvedOrder = reconcileSpotOrderUpdate(currentOrder, order);
  const bill = resolvedOrder.bill;
  const billVersion = bill?.updatedAt
    ? `${bill.id}:${bill.lifecycleRound ?? "1"}:${bill.updatedAt}`
    : null;
  const lifecycleVersion = `${resolvedOrder.id}:${resolvedOrder.lifecycleRound ?? "1"}:${resolvedOrder.status}:${bill?.status ?? "none"}:${bill?.updatedAt ?? "none"}:${resolvedOrder.completedAt ?? "none"}:${resolvedOrder.cancelledAt ?? "none"}`;
  const lifecycleUnverified = lifecycleVersion === unverifiedLifecycleVersion;
  const paymentUnverified =
    billVersion !== null && billVersion === unverifiedPaymentVersion;
  const supplementUnverified =
    billVersion !== null && billVersion === unverifiedSupplementVersion;
  const actions = resolveSpotOrderActions(
    view,
    resolvedOrder.status,
    bill?.status,
  );
  const canSupplementSerialNumber =
    actions.canSupplementSerialNumber && !bill?.serialNumber;
  const timeline = buildSpotOrderTimeline(resolvedOrder);
  const counterparty =
    view === "seller" ? resolvedOrder.bill?.payer : resolvedOrder.seller;
  const showCounterparty = Boolean(
    counterparty?.name && counterparty.name !== resolvedOrder.store?.name,
  );

  async function mutate(action: Exclude<ConfirmationAction, null>) {
    if (pendingRef.current || lifecycleUnverified) return;
    const orderId = resolvedOrder.id;
    const billToConfirm = bill;
    if (!(await ensureAgreement(() => setConfirmation(null)))) return;
    if (pendingRef.current || lifecycleUnverified) return;
    pendingRef.current = true;
    setPending(true);
    try {
      if (action === "cancel") {
        setCurrentOrder(
          await cancelSpotOrder(
            {
              spotOrderId: orderId,
              lifecycleRound: resolvedOrder.lifecycleRound,
              updatedAt: resolvedOrder.updatedAt,
            },
            { dataSource, connectBaseUrl },
          ),
        );
        toast.success("订单已取消");
      } else if (action === "complete") {
        setCurrentOrder(
          await completeSpotOrder(
            {
              spotOrderId: orderId,
              lifecycleRound: resolvedOrder.lifecycleRound,
              updatedAt: resolvedOrder.updatedAt,
            },
            { dataSource, connectBaseUrl },
          ),
        );
        toast.success("订单已完成");
      } else if (billToConfirm?.updatedAt) {
        const updatedBill = await confirmBill(
          {
            billId: billToConfirm.id,
            lifecycleRound: billToConfirm.lifecycleRound,
            updatedAt: billToConfirm.updatedAt,
          },
          { dataSource, connectBaseUrl },
        );
        setCurrentOrder((value) =>
          reconcileSpotOrderUpdate(value, {
            ...resolvedOrder,
            bill: updatedBill,
          }),
        );
        toast.success("已确认收款");
      }
      setConfirmation(null);
      setUnverifiedLifecycleVersion(null);
      router.refresh();
    } catch (error) {
      setConfirmation(null);
      try {
        const latestOrder = await getSpotOrderDetail(orderId, {
          dataSource,
          connectBaseUrl,
        });
        setCurrentOrder(latestOrder);
        setUnverifiedLifecycleVersion(null);
        const completed =
          action === "cancel"
            ? latestOrder.status === "cancelled"
            : action === "complete"
              ? latestOrder.status === "completed"
              : latestOrder.bill?.status === "completed";
        if (completed) {
          toast.info("已读取最新订单状态");
        } else {
          toast.error(
            error instanceof Error
              ? `${error.message}，订单已刷新，请核对后重试`
              : "订单状态已刷新，请核对后重试",
          );
        }
      } catch {
        setUnverifiedLifecycleVersion(lifecycleVersion);
        toast.error("无法确认操作结果，正在刷新订单，请核对后再操作");
      }
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function supplement() {
    if (
      !bill?.updatedAt ||
      !serialNumber.trim() ||
      pendingRef.current ||
      supplementUnverified
    )
      return;
    const billToSupplement = bill;
    const billVersion = bill.updatedAt;
    const submittedSerialNumber = serialNumber.trim();
    if (!(await ensureAgreement(() => setSupplementOpen(false)))) return;
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    try {
      const updatedBill = await supplementBillSerialNumber(
        {
          billId: billToSupplement.id,
          lifecycleRound: billToSupplement.lifecycleRound,
          serialNumber: submittedSerialNumber,
          updatedAt: billVersion,
        },
        { dataSource, connectBaseUrl },
      );
      setCurrentOrder((value) =>
        reconcileSpotOrderUpdate(value, {
          ...resolvedOrder,
          bill: updatedBill,
        }),
      );
      setUnverifiedSupplementVersion(null);
      setSerialNumber("");
      setSupplementOpen(false);
      toast.success("支付流水号已补充");
      router.refresh();
    } catch (error) {
      try {
        const latestBill = await getBill(billToSupplement.id, {
          dataSource,
          connectBaseUrl,
        });
        setCurrentOrder((value) =>
          reconcileSpotOrderUpdate(value, {
            ...resolvedOrder,
            bill: latestBill,
          }),
        );
        setSupplementOpen(false);
        if (latestBill.serialNumber === submittedSerialNumber) {
          setUnverifiedSupplementVersion(null);
          setSerialNumber("");
          toast.info("已读取最新支付流水号");
        } else {
          toast.error(
            error instanceof Error
              ? `${error.message}，账单已刷新`
              : "账单已刷新，请核对后重试",
          );
        }
      } catch {
        setUnverifiedSupplementVersion(
          `${billToSupplement.id}:${billToSupplement.lifecycleRound ?? "1"}:${billVersion}`,
        );
        setSupplementOpen(false);
        toast.error("无法确认流水号提交结果，正在刷新订单，请核对后再操作");
      }
      router.refresh();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <Button variant="ghost" asChild className="-ml-3 mb-2">
            <Link href={returnTo}>
              <RiArrowLeftLine data-icon="inline-start" aria-hidden="true" />
              返回订单
            </Link>
          </Button>
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="truncate text-3xl font-semibold tracking-tight">
              订单详情
            </h1>
            <Badge
              variant={getStatusBadgeVariant(resolvedOrder.status)}
              className="shrink-0"
            >
              {getSpotOrderStatusLabel(
                view,
                resolvedOrder.status,
                bill?.status,
              )}
            </Badge>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
            <span className="truncate font-mono tabular-nums">
              {resolvedOrder.orderNo || resolvedOrder.id}
            </span>
            <CopyButton
              value={resolvedOrder.orderNo || String(resolvedOrder.id)}
              label="订单号"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {view === "buyer" ? (
            <LarkContactButton
              target="spot-seller"
              orderId={String(resolvedOrder.id)}
              dataSource={dataSource}
              connectBaseUrl={connectBaseUrl}
              label="联系卖家"
            />
          ) : null}
          {actions.canCancel ? (
            <Button
              variant="destructive-text"
              onClick={() => setConfirmation("cancel")}
              disabled={lifecycleUnverified}
            >
              取消订单
            </Button>
          ) : null}
        </div>
      </div>

      {timeline.length > 0 ? (
        <Card>
          <CardContent className="overflow-x-auto p-5">
            <div
              className="grid gap-0"
              style={{
                gridTemplateColumns: `repeat(${timeline.length}, minmax(8rem, 1fr))`,
              }}
            >
              {timeline.map((node, index) => (
                <div
                  key={`${node.label}-${node.timestamp}`}
                  className="relative flex min-w-0 flex-col items-center gap-2 px-2 text-center"
                >
                  <span
                    className={cn(
                      "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-primary bg-primary text-primary-foreground",
                      node.kind === "cancelled" &&
                        "border-destructive bg-destructive text-destructive-foreground",
                    )}
                  >
                    {node.kind === "cancelled" ? (
                      <RiCloseCircleLine className="size-4" aria-hidden="true" />
                    ) : (
                      <RiCheckboxCircleLine
                        className="size-4"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{node.label}</p>
                    <p className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                      {formatDate(node.timestamp)}
                    </p>
                  </div>
                  {index < timeline.length - 1 ? (
                    <span
                      className={cn(
                        "absolute left-1/2 right-[-50%] top-4 h-px",
                        timeline[index + 1]?.kind === "cancelled"
                          ? "bg-destructive"
                          : "bg-primary",
                      )}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(20rem,3fr)]">
        <Card>
          <CardHeader>
            <CardTitle>商品与订单信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex min-w-0 gap-4">
              <ManagedImage
                src={resolvedOrder.productImageUrl}
                alt={resolvedOrder.productTitle}
                fit="contain"
                sizes="112px"
                fetchPriority="high"
                preview
                className="size-28 shrink-0 rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold">
                  {resolvedOrder.productTitle}
                </h2>
                {resolvedOrder.productDescription ? (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {resolvedOrder.productDescription}
                  </p>
                ) : null}
                <p className="mt-4 text-sm tabular-nums">
                  {formatPrice(resolvedOrder.unitPriceCents)} ×{" "}
                  {resolvedOrder.quantity}
                </p>
              </div>
              <p className="shrink-0 text-xl font-semibold tabular-nums">
                {formatPrice(resolvedOrder.totalAmountCents)}
              </p>
            </div>
            <Separator />
            <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
              {resolvedOrder.store?.name ? (
                <>
                  <dt className="text-muted-foreground">店铺</dt>
                  <dd className="truncate">{resolvedOrder.store.name}</dd>
                </>
              ) : null}
              {resolvedOrder.store?.address ? (
                <>
                  <dt className="text-muted-foreground">店铺地址</dt>
                  <dd>{resolvedOrder.store.address}</dd>
                </>
              ) : null}
              {showCounterparty && counterparty ? (
                <>
                  <dt className="text-muted-foreground">
                    {view === "seller" ? "买家" : "卖家"}
                  </dt>
                  <dd className="flex min-w-0 items-center gap-2">
                    <Avatar className="size-6" aria-hidden="true">
                      <AvatarImage
                        src={counterparty.avatarUrl || undefined}
                        alt=""
                      />
                      <AvatarFallback className="text-xs">
                        {Array.from(counterparty.name.trim())[0] ||
                          (view === "seller" ? "买" : "卖")}
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 truncate">{counterparty.name}</span>
                  </dd>
                </>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <CardTitle>支付信息</CardTitle>
              {bill ? (
                <div className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
                  <span className="truncate font-mono tabular-nums">
                    {bill.billNo || bill.id}
                  </span>
                  <CopyButton
                    value={bill.billNo || String(bill.id)}
                    label="账单号"
                  />
                </div>
              ) : null}
            </div>
            {bill ? (
              <Badge
                variant={getBillBadgeVariant(bill.status)}
                className="shrink-0"
              >
                {getBillStatusLabel(bill.status)}
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            {bill ? (
              <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">应付金额</dt>
                <dd className="font-semibold tabular-nums">
                  {formatPrice(bill.amountCents)}
                </dd>
                {bill.payee?.name ? (
                  <>
                    <dt className="text-muted-foreground">收款方</dt>
                    <dd className="flex min-w-0 items-center gap-2 font-medium">
                      <Avatar className="size-6" aria-hidden="true">
                        <AvatarImage
                          src={bill.payee.avatarUrl || undefined}
                          alt=""
                        />
                        <AvatarFallback className="text-xs">
                          {Array.from(bill.payee.name.trim())[0] || "未"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 break-all">
                        {bill.payee.name}
                      </span>
                    </dd>
                  </>
                ) : null}
                {bill.verifyCode ? (
                  <>
                    <dt className="flex items-center gap-1 text-muted-foreground">
                      付款标识码
                      <PaymentCodeHelp />
                    </dt>
                    <dd className="flex items-center gap-1.5 font-mono text-lg font-semibold tracking-widest tabular-nums">
                      <span>{bill.verifyCode}</span>
                      <CopyButton value={bill.verifyCode} label="付款标识码" />
                    </dd>
                  </>
                ) : null}
                {bill.channel ? (
                  <>
                    <dt className="text-muted-foreground">支付方式</dt>
                    <dd className="flex items-center gap-1.5">
                      {bill.channel === "wechat" ? (
                        <RiWechatPayLine
                          className="size-4 text-[#07c160]"
                          aria-hidden="true"
                        />
                      ) : (
                        <RiAlipayLine
                          className="size-4 text-[#1677ff]"
                          aria-hidden="true"
                        />
                      )}
                      {bill.channel === "wechat" ? "微信支付" : "支付宝"}
                    </dd>
                  </>
                ) : null}
                {bill.serialNumber ? (
                  <>
                    <dt className="text-muted-foreground">流水号</dt>
                    <dd className="break-all font-mono tabular-nums">
                      {bill.serialNumber}
                    </dd>
                  </>
                ) : null}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                {resolvedOrder.status === "completed" && !resolvedOrder.billId
                  ? "无需支付，订单已完成"
                  : "账单尚未生成。"}
              </p>
            )}
            {bill?.status === "submitted" ? (
              <p className="border-t pt-3 text-sm text-muted-foreground">
                {view === "seller"
                  ? "买家已提交付款信息，请核对到账后确认收款"
                  : "付款信息已提交，等待卖家核对到账"}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {actions.canPay ? (
                <Button
                  onClick={() => setPaymentOpen(true)}
                  disabled={
                    !bill?.updatedAt || !bill.payee?.id || paymentUnverified
                  }
                >
                  立即支付
                </Button>
              ) : null}
              {canSupplementSerialNumber ? (
                <Button
                  variant="plain"
                  className="h-auto min-h-0 px-0 py-0 text-sm leading-5"
                  onClick={() => setSupplementOpen(true)}
                  disabled={supplementUnverified}
                >
                  忘记备注？补充流水号
                </Button>
              ) : null}
              {actions.canConfirmPayment ? (
                <Button
                  onClick={() => setConfirmation("confirm")}
                  disabled={!bill?.updatedAt || lifecycleUnverified}
                >
                  确认收款
                </Button>
              ) : null}
              {actions.canComplete ? (
                <Button
                  onClick={() => setConfirmation("complete")}
                  disabled={lifecycleUnverified}
                >
                  确认完成
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      {paymentUnverified || supplementUnverified || lifecycleUnverified ? (
        <p className="text-sm text-muted-foreground">
          操作结果待核实，订单更新后可继续操作。
        </p>
      ) : null}

      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        order={resolvedOrder}
        dataSource={dataSource}
        connectBaseUrl={connectBaseUrl}
        onPaid={(updatedBill) => {
          setUnverifiedPaymentVersion(null);
          setCurrentOrder((value) =>
            reconcileSpotOrderUpdate(value, {
              ...resolvedOrder,
              bill: updatedBill,
            }),
          );
          router.refresh();
        }}
        onBillRefresh={(latestBill) => {
          if (latestBill) {
            setUnverifiedPaymentVersion(null);
            setCurrentOrder((value) =>
              reconcileSpotOrderUpdate(value, {
                ...resolvedOrder,
                bill: latestBill,
              }),
            );
          } else if (billVersion) {
            setUnverifiedPaymentVersion(billVersion);
          }
          router.refresh();
        }}
        unverified={paymentUnverified}
      />

      <Dialog
        open={Boolean(confirmation)}
        onOpenChange={(open) =>
          !open && !pendingRef.current && setConfirmation(null)
        }
      >
        <DialogContent showCloseButton={!pending}>
          <DialogHeader>
            <DialogTitle>
              {confirmation === "cancel"
                ? "取消订单"
                : confirmation === "complete"
                  ? "完成订单"
                  : "确认收款"}
            </DialogTitle>
            <DialogDescription>
              {confirmation === "cancel"
                ? bill?.status === "submitted"
                  ? "你已提交付款信息。取消订单不会自动退款，请先与卖家协商退款后再确认取消。"
                  : "取消后订单与关联账单将关闭，且无法恢复。确认继续吗？"
                : confirmation === "complete"
                  ? "确认已经收到商品且无误吗？确认后订单将完成。"
                  : bill?.verifyCode
                    ? `请核对付款标识码 ${bill.verifyCode} 和到账金额 ${formatPrice(bill.amountCents)}，确认实际到账后再继续。`
                    : `请核对到账金额 ${formatPrice(bill?.amountCents ?? resolvedOrder.totalAmountCents)}，确认实际到账后再继续。`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => !pendingRef.current && setConfirmation(null)}
              disabled={pending || lifecycleUnverified}
            >
              返回检查
            </Button>
            <Button
              type="button"
              variant={confirmation === "cancel" ? "destructive" : "default"}
              onClick={() => confirmation && mutate(confirmation)}
              disabled={pending || lifecycleUnverified}
            >
              {pending ? <Spinner data-icon="inline-start" /> : null}
              {confirmation === "cancel"
                ? "取消订单"
                : confirmation === "complete"
                  ? "完成订单"
                  : "确认已到账"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={supplementOpen}
        onOpenChange={(open) => {
          if (pendingRef.current) return;
          if (!open) setSerialNumber("");
          setSupplementOpen(open);
        }}
      >
        <DialogContent showCloseButton={!pending}>
          <DialogHeader>
            <DialogTitle>补充支付流水号</DialogTitle>
            <DialogDescription className="sr-only">
              忘记备注付款标识码时，可补充交易单号协助核款
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              void supplement();
            }}
          >
            <Input
              aria-label="支付流水号"
              value={serialNumber}
              onChange={(event) => setSerialNumber(event.target.value)}
              placeholder="请输入交易单号或流水号"
              className="font-mono tabular-nums"
              autoComplete="off"
              spellCheck={false}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (pendingRef.current) return;
                  setSerialNumber("");
                  setSupplementOpen(false);
                }}
                disabled={pending}
              >
                取消
              </Button>
              <Button type="submit" disabled={pending || !serialNumber.trim()}>
                {pending ? <Spinner data-icon="inline-start" /> : null}提交
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PaymentDialog({
  open,
  onOpenChange,
  order,
  dataSource,
  connectBaseUrl,
  onPaid,
  onBillRefresh,
  unverified,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SpotOrder;
  dataSource: DataSource;
  connectBaseUrl: string;
  onPaid: (bill: NonNullable<SpotOrder["bill"]>) => void;
  onBillRefresh: (bill: PaymentBill | null) => void;
  unverified: boolean;
}) {
  const { ensureAgreement } = useTransactionAgreement();
  const [channel, setChannel] = useState<PaymentQrChannel>("wechat");
  const [qrResult, setQrResult] = useState<{
    key: string;
    codes: Partial<Record<PaymentQrChannel, string>>;
    error: boolean;
  } | null>(null);
  const [paying, setPaying] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const payingRef = useRef(false);
  const bill = order.bill;
  const payeeName = bill?.payee?.name?.trim() || "未提供姓名";
  const qrKey =
    bill?.payee?.id && bill.updatedAt
      ? `${bill.id}:${bill.lifecycleRound ?? "1"}:${bill.payee.id}:${bill.updatedAt}:${reloadCount}`
      : null;
  const currentCodes =
    qrResult?.key === qrKey && !qrResult.error ? qrResult.codes : {};
  const qrError = qrResult?.key === qrKey && qrResult.error;
  const loading = open && Boolean(qrKey) && qrResult?.key !== qrKey;

  useEffect(() => {
    const payeeId = bill?.payee?.id;
    if (!open || !payeeId || !qrKey || qrResult?.key === qrKey) return;
    let cancelled = false;
    void listPaymentQrCodes({ dataSource, connectBaseUrl, ownerId: payeeId })
      .then((result) => {
        if (cancelled) return;
        const mapped = Object.fromEntries(
          result.map((item) => [item.channel, item.content]),
        ) as Partial<Record<PaymentQrChannel, string>>;
        setQrResult({ key: qrKey, codes: mapped, error: false });
        const preferred = readDefaultPaymentPlatform();
        setChannel(
          mapped[preferred] ? preferred : mapped.wechat ? "wechat" : "alipay",
        );
      })
      .catch(() => {
        if (!cancelled) setQrResult({ key: qrKey, codes: {}, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [bill?.payee?.id, connectBaseUrl, dataSource, open, qrKey, qrResult?.key]);

  async function submitPayment() {
    if (
      !bill?.updatedAt ||
      !currentCodes[channel] ||
      payingRef.current ||
      unverified
    )
      return;
    const billToPay = bill;
    const billVersion = bill.updatedAt;
    const paymentChannel = channel;
    if (!(await ensureAgreement(() => onOpenChange(false)))) return;
    if (payingRef.current) return;
    payingRef.current = true;
    setPaying(true);
    try {
      const updated = await payBill(
        {
          billId: billToPay.id,
          lifecycleRound: billToPay.lifecycleRound,
          channel: paymentChannel,
          updatedAt: billVersion,
        },
        { dataSource, connectBaseUrl },
      );
      onPaid(updated);
      onOpenChange(false);
      toast.success("已提交支付，等待卖家确认");
    } catch (error) {
      try {
        const latestBill = await getBill(billToPay.id, {
          dataSource,
          connectBaseUrl,
        });
        onOpenChange(false);
        if (
          latestBill.status === "submitted" ||
          latestBill.status === "completed"
        ) {
          onPaid(latestBill);
          toast.info("已读取最新支付状态");
        } else {
          onBillRefresh(latestBill);
          toast.error(
            latestBill.status === "unpaid"
              ? "支付确认未完成，账单已刷新，请核对后重试"
              : error instanceof Error
                ? error.message
                : "账单状态已更新，请核对后重试",
          );
        }
      } catch {
        onOpenChange(false);
        onBillRefresh(null);
        toast.error("无法确认支付结果，正在刷新订单，请核对后再操作");
      }
    } finally {
      payingRef.current = false;
      setPaying(false);
    }
  }

  const content = currentCodes[channel];
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (payingRef.current) return;
        if (!next) setQrResult(null);
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="flex max-h-[min(90dvh,48rem)] flex-col sm:max-w-2xl"
        showCloseButton={!paying}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>扫码支付</DialogTitle>
          <DialogDescription className="sr-only">
            核对收款方、金额和付款标识码后扫码支付
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 gap-5 overflow-y-auto overscroll-contain sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-lg bg-muted/70 p-3 text-sm">
              <dt className="text-muted-foreground">应付金额</dt>
              <dd className="font-semibold tabular-nums text-primary">
                {formatPrice(bill?.amountCents ?? order.totalAmountCents)}
              </dd>
              <dt className="text-muted-foreground">收款人</dt>
              <dd className="flex min-w-0 items-center gap-2 font-medium">
                <Avatar className="size-6" aria-hidden="true">
                  <AvatarImage
                    src={bill?.payee?.avatarUrl || undefined}
                    alt=""
                  />
                  <AvatarFallback className="bg-background text-xs">
                    {Array.from(payeeName)[0]}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 break-all">{payeeName}</span>
              </dd>
              <dt className="flex items-center gap-1 text-muted-foreground">
                付款标识码
                <PaymentCodeHelp />
              </dt>
              <dd className="flex items-center gap-1.5 break-all font-mono font-semibold tabular-nums">
                <span>{bill?.verifyCode || "暂无"}</span>
                {bill?.verifyCode ? (
                  <CopyButton value={bill.verifyCode} label="付款标识码" />
                ) : null}
              </dd>
            </dl>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Tabs
              value={channel}
              onValueChange={(value) => setChannel(value as PaymentQrChannel)}
            >
              <TabsList className="w-full">
                <TabsTrigger value="wechat" disabled={!currentCodes.wechat}>
                  <RiWechatPayLine
                    aria-hidden="true"
                    className="size-4 text-[#07c160]"
                  />
                  微信支付
                </TabsTrigger>
                <TabsTrigger value="alipay" disabled={!currentCodes.alipay}>
                  <RiAlipayLine
                    aria-hidden="true"
                    className="size-4 text-[#1677ff]"
                  />
                  支付宝
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex min-h-56 items-center justify-center rounded-xl bg-muted p-4">
              {loading ? (
                <Spinner className="text-primary" />
              ) : content ? (
                <div className="relative inline-flex items-center justify-center overflow-hidden rounded-lg bg-white p-2 shadow-sm ring-1 ring-border">
                  <QRCodeCanvas
                    value={content}
                    size={192}
                    level="H"
                    marginSize={2}
                    title={
                      channel === "wechat" ? "微信支付收款码" : "支付宝收款码"
                    }
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-1/2 top-1/2 flex size-[38px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md bg-white shadow-sm ring-1",
                      channel === "wechat"
                        ? "text-[#07c160] ring-[#07c160]/15"
                        : "text-[#1677ff] ring-[#1677ff]/15",
                    )}
                  >
                    {channel === "wechat" ? (
                      <RiWechatPayFill className="size-6" />
                    ) : (
                      <RiAlipayFill className="size-6" />
                    )}
                  </span>
                </div>
              ) : qrError ? (
                <Button
                  variant="outline"
                  onClick={() => setReloadCount((value) => value + 1)}
                >
                  收款码加载失败，重试
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">暂无可用收款码</p>
              )}
            </div>
          </div>
        </div>
        <DialogFooter className="shrink-0">
          <Button
            variant="outline"
            onClick={() => !payingRef.current && onOpenChange(false)}
            disabled={paying}
          >
            稍后支付
          </Button>
          <Button
            onClick={submitPayment}
            disabled={paying || !content || !bill?.updatedAt || unverified}
          >
            {paying ? <Spinner data-icon="inline-start" /> : null}我已支付
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function getBillStatusLabel(status: PaymentBill["status"]): string {
  if (status === "unpaid") return "待支付";
  if (status === "submitted") return "待确认收款";
  if (status === "completed") return "已完成";
  if (status === "closed") return "已关闭";
  return "状态异常";
}

function getBillBadgeVariant(status: PaymentBill["status"]) {
  if (status === "unpaid") return "payment" as const;
  if (status === "submitted") return "review" as const;
  if (status === "completed") return "success" as const;
  if (status === "closed") return "neutral" as const;
  return "neutral" as const;
}

function buildSpotOrderTimeline(order: SpotOrder) {
  return [
    { label: "创建订单", timestamp: order.createdAt, kind: "created" },
    { label: "完成支付", timestamp: order.paidAt, kind: "paid" },
    { label: "完成订单", timestamp: order.completedAt, kind: "completed" },
    { label: "取消订单", timestamp: order.cancelledAt, kind: "cancelled" },
  ].filter((node): node is { label: string; timestamp: string; kind: string } =>
    isValidTimestamp(node.timestamp),
  );
}

const desktopSpotDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value: string) {
  return desktopSpotDateFormatter.format(new Date(value));
}

function isValidTimestamp(value: string | null): value is string {
  if (!value) return false;
  return !Number.isNaN(Date.parse(value));
}

export function SpotOrderDetail(
  props: Parameters<typeof SpotOrderDetailContent>[0],
) {
  return (
    <SpotOrderDetailContent
      key={`${props.order.id}:${props.order.lifecycleRound ?? "1"}`}
      {...props}
    />
  );
}
