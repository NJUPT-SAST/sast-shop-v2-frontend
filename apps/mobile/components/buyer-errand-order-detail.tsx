"use client";

import { useRef, useState } from "react";
import Link from "@/components/mobile-link";
import { useRouter } from "next/navigation";
import {
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiArrowDownSLine,
  RiEditLine,
  RiErrorWarningLine,
  RiFileList3Line,
  RiInformationLine,
  RiTimeLine,
} from "@remixicon/react";
import {
  cancelErrandDemand,
  getBuyerErrandOrderDetail,
  type BuyerErrandOrderDetail,
  type BuyerErrandOrderProductItem,
  type DataSource,
  type PaymentBill,
} from "@sast-shop/api";
import { formatPrice } from "@sast-shop/domain";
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import { CopyButton } from "@workspace/ui/components/copy-button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@workspace/ui/components/responsive-dialog";
import { Separator } from "@workspace/ui/components/separator";
import { Spinner } from "@workspace/ui/components/spinner";
import { toast } from "sonner";

import {
  buildBuyerErrandOrderTimeline,
  getBuyerErrandOrderAmountBreakdown,
  reconcileBuyerErrandOrderUpdate,
  resolveBuyerErrandPaymentState,
} from "@/lib/buyer-errand-order-detail";
import { resolveOrderContactAction } from "@/lib/order-contact";
import { getStatusBadgeVariant, getStatusLabel } from "@/lib/order-filters";
import { isValidRouteId } from "@/lib/route-id";
import { ManagedImage } from "./managed-image";
import { PaymentBillCard as BillCard } from "./payment-bill-card";
import {
  LarkContactButton,
  useLarkContactAvailability,
} from "./lark-contact-button";
import { MobileFixedFooter } from "./mobile-fixed-footer";
import { MobileHeaderActions } from "./mobile-header-actions";
import {
  isPayablePaymentBill,
  PaymentSection,
  SupplementSerialNumberDialog,
} from "./payment-flow";
import { useTransactionAgreement } from "./transaction-agreement-provider";

function BuyerErrandOrderDetailViewContent({
  order,
  dataSource,
  connectBaseUrl,
}: {
  order: BuyerErrandOrderDetail;
  dataSource: DataSource;
  connectBaseUrl: string;
}) {
  const router = useRouter();
  const { ensureAgreement } = useTransactionAgreement();
  const [currentOrder, setCurrentOrder] = useState(order);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelUnverified, setCancelUnverified] = useState(false);
  const cancellingRef = useRef(false);
  const [unverifiedPaymentBillVersion, setUnverifiedPaymentBillVersion] =
    useState<string | null>(null);
  const [unverifiedSupplementBillVersion, setUnverifiedSupplementBillVersion] =
    useState<string | null>(null);
  const resolvedOrder = reconcileBuyerErrandOrderUpdate(currentOrder, order);
  const bill = resolvedOrder.bill;
  const paymentState = resolveBuyerErrandPaymentState(
    resolvedOrder.status,
    bill,
  );
  const payableBill = isPayablePaymentBill(bill) ? bill : null;
  const paymentBillVersion = bill?.updatedAt
    ? `${bill.id}:${bill.lifecycleRound ?? "1"}:${bill.updatedAt}`
    : null;
  const paymentVersionUnverified =
    paymentBillVersion !== null &&
    paymentBillVersion === unverifiedPaymentBillVersion;
  const supplementBillVersion = bill?.updatedAt
    ? `${bill.id}:${bill.lifecycleRound ?? "1"}:${bill.updatedAt}`
    : null;
  const supplementVersionUnverified =
    supplementBillVersion !== null &&
    supplementBillVersion === unverifiedSupplementBillVersion;
  const canSupplementSerialNumber = Boolean(
    paymentState === "submitted" &&
    bill?.updatedAt &&
    !bill.serialNumber &&
    !supplementVersionUnverified,
  );
  const feishuUiEnvironment = useLarkContactAvailability();
  const contactAction = resolveOrderContactAction({
    orderType: "errand",
    view: "participant",
    isFeishuEnvironment: feishuUiEnvironment,
  });
  const canContactCaptain = Boolean(contactAction);
  const canManageOpenDemand =
    resolvedOrder.status === "open" && !cancelUnverified;
  const modifyDemandHref =
    canManageOpenDemand &&
    resolvedOrder.store?.id &&
    isValidRouteId(resolvedOrder.store.id)
      ? `/group/shop/${resolvedOrder.store.id}?editDemandId=${resolvedOrder.id}`
      : null;
  const canPayOrder =
    paymentState === "payable" &&
    Boolean(payableBill) &&
    !paymentVersionUnverified;
  const hasPrimaryAction = Boolean(modifyDemandHref) || canPayOrder;
  const showActionBar = canContactCaptain || hasPrimaryAction;

  async function confirmCancelDemand() {
    if (cancellingRef.current || cancelUnverified) return;
    if (!(await ensureAgreement(() => setCancelOpen(false)))) return;
    if (cancellingRef.current) return;
    cancellingRef.current = true;
    setCancelling(true);
    try {
      await cancelErrandDemand(resolvedOrder.id, {
        dataSource,
        connectBaseUrl,
        updatedAt: resolvedOrder.updatedAt ?? undefined,
        lifecycleRound: resolvedOrder.lifecycleRound ?? "1",
      });
      setCancelOpen(false);
      setCurrentOrder((value) => ({ ...value, status: "cancelled" }));
      toast.success("跑腿需求已撤回");
      router.refresh();
    } catch (caught) {
      try {
        const latest = await getBuyerErrandOrderDetail(resolvedOrder.id, {
          dataSource,
          connectBaseUrl,
        });
        setCurrentOrder(latest);
        setCancelOpen(false);
        if (latest.status === "cancelled") {
          toast.info("已读取最新撤回状态");
        } else {
          toast.error(
            caught instanceof Error
              ? `${caught.message}，需求状态已刷新`
              : "撤回未完成，请核对后重试",
          );
        }
      } catch {
        setCancelUnverified(true);
        setCancelOpen(false);
        toast.error("无法确认撤回结果，请重新进入订单核对状态");
      }
      router.refresh();
    } finally {
      cancellingRef.current = false;
      setCancelling(false);
    }
  }

  function updateBill(updatedBill: PaymentBill) {
    setCurrentOrder((value) =>
      reconcileBuyerErrandOrderUpdate(value, {
        ...resolvedOrder,
        bill: updatedBill,
      }),
    );
    router.refresh();
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <MobileHeaderActions>
        {canManageOpenDemand ? (
          <Button
            type="button"
            variant="destructive-text"
            size="touch"
            disabled={cancelling}
            onClick={() => setCancelOpen(true)}
          >
            撤回需求
          </Button>
        ) : null}
      </MobileHeaderActions>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-3 pb-0">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <h1 className="text-lg font-semibold">跑腿订单详情</h1>
            <Badge
              variant={getStatusBadgeVariant(resolvedOrder.status)}
              className="shrink-0"
            >
              {getStatusLabel(resolvedOrder.status)}
            </Badge>
          </div>
          {resolvedOrder.store?.name ? (
            <p className="truncate text-sm text-muted-foreground">
              {resolvedOrder.store.name}
            </p>
          ) : null}
          <div className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
            <span className="min-w-0 truncate font-mono tabular-nums">
              {resolvedOrder.id}
            </span>
            <CopyButton value={String(resolvedOrder.id)} label="订单号" />
          </div>
        </div>

        <OrderTimelinePanel
          open={timelineOpen}
          onOpenChange={setTimelineOpen}
          order={resolvedOrder}
        />

        <StatusNotice
          status={resolvedOrder.status}
          paymentState={paymentState}
        />
        <CaptainCard order={resolvedOrder} />
        <ProductItemsCard items={resolvedOrder.productItems} />
        <AmountSummaryCard order={resolvedOrder} />
        {bill ? (
          <BillCard
            bill={bill}
            submittedMessage="付款信息已提交，等待团长核对到账"
            onSupplement={
              canSupplementSerialNumber
                ? () => setSupplementOpen(true)
                : undefined
            }
          />
        ) : null}
        {paymentVersionUnverified ? (
          <Alert>
            <AlertTitle>支付结果待确认</AlertTitle>
            <AlertDescription>
              请重新进入订单查看最新账单后再操作。
            </AlertDescription>
          </Alert>
        ) : null}
        {supplementVersionUnverified ? (
          <Alert>
            <AlertTitle>流水号状态待确认</AlertTitle>
            <AlertDescription>
              请重新进入订单查看最新账单后再操作。
            </AlertDescription>
          </Alert>
        ) : null}
        {cancelUnverified ? (
          <Alert>
            <AlertTitle>撤回结果待确认</AlertTitle>
            <AlertDescription>
              请重新进入订单核对最新需求状态后再操作。
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      {showActionBar ? (
        <MobileFixedFooter>
          {contactAction ? (
            <LarkContactButton
              target={contactAction.target}
              orderId={String(resolvedOrder.id)}
              dataSource={dataSource}
              connectBaseUrl={connectBaseUrl}
              label={contactAction.label}
              iconOnly={hasPrimaryAction}
              className={hasPrimaryAction ? "shrink-0" : "w-full"}
            />
          ) : null}
          {modifyDemandHref ? (
            <Button asChild variant="outline" className="flex-1">
              <Link href={modifyDemandHref}>
                <RiEditLine data-icon="inline-start" aria-hidden="true" />
                修改需求
              </Link>
            </Button>
          ) : null}
          {paymentState === "payable" &&
          payableBill &&
          !paymentVersionUnverified ? (
            <Button
              type="button"
              className="flex-1 tabular-nums"
              onClick={() => setPaymentOpen(true)}
            >
              去支付 {formatPrice(payableBill.amountCents)}
            </Button>
          ) : null}
        </MobileFixedFooter>
      ) : null}

      <ResponsiveDialog
        forceDrawer
        open={cancelOpen}
        dismissible={!cancelling}
        onOpenChange={(next) => {
          if (!cancellingRef.current) setCancelOpen(next);
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>撤回跑腿需求？</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              撤回后该需求将从跑腿大厅移除，团长将无法接单，此操作不可撤销。
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={cancelling}
              onClick={() => setCancelOpen(false)}
            >
              保留需求
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelling}
              onClick={() => void confirmCancelDemand()}
            >
              {cancelling ? <Spinner data-icon="inline-start" /> : null}
              {cancelling ? "正在撤回" : "撤回需求"}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      {paymentState === "payable" &&
      payableBill &&
      !paymentVersionUnverified ? (
        <PaymentSection
          open={paymentOpen}
          onOpenChange={setPaymentOpen}
          bill={payableBill}
          dataSource={dataSource}
          connectBaseUrl={connectBaseUrl}
          onSuccess={(updatedBill) => {
            setUnverifiedPaymentBillVersion(null);
            updateBill(updatedBill);
            setPaymentOpen(false);
          }}
          onBillRefresh={(latestBill) => {
            if (latestBill) {
              setUnverifiedPaymentBillVersion(null);
              updateBill(latestBill);
            } else {
              setUnverifiedPaymentBillVersion(paymentBillVersion);
              router.refresh();
            }
          }}
        />
      ) : null}

      {canSupplementSerialNumber && bill?.updatedAt ? (
        <SupplementSerialNumberDialog
          open={supplementOpen}
          onOpenChange={setSupplementOpen}
          billId={bill.id}
          billUpdatedAt={bill.updatedAt}
          lifecycleRound={bill.lifecycleRound}
          dataSource={dataSource}
          connectBaseUrl={connectBaseUrl}
          onSuccess={(updatedBill) => {
            setUnverifiedSupplementBillVersion(null);
            updateBill(updatedBill);
          }}
          onBillRefresh={(latestBill) => {
            if (latestBill) {
              setUnverifiedSupplementBillVersion(null);
              updateBill(latestBill);
            } else {
              setUnverifiedSupplementBillVersion(supplementBillVersion);
              router.refresh();
            }
          }}
        />
      ) : null}
    </div>
  );
}

function StatusNotice({
  status,
  paymentState,
}: {
  status: BuyerErrandOrderDetail["status"];
  paymentState: ReturnType<typeof resolveBuyerErrandPaymentState>;
}) {
  if (status === "open") {
    return (
      <Alert>
        <RiTimeLine aria-hidden="true" />
        <AlertTitle>等待团长接单</AlertTitle>
        <AlertDescription>
          尚未接单的商品会继续保留在跑腿大厅；接单后可在此查看采购进度。
        </AlertDescription>
      </Alert>
    );
  }

  if (paymentState === "self_purchase") {
    return (
      <Alert>
        <RiInformationLine aria-hidden="true" />
        <AlertTitle>无需支付</AlertTitle>
        <AlertDescription>团长自购，当前订单无需支付。</AlertDescription>
      </Alert>
    );
  }

  if (paymentState === "unavailable") {
    return (
      <Alert variant="destructive">
        <RiErrorWarningLine aria-hidden="true" />
        <AlertTitle>支付信息暂不可用</AlertTitle>
        <AlertDescription>
          账单缺少收款人或版本信息，为避免付错款，当前不能发起支付。
        </AlertDescription>
      </Alert>
    );
  }

  return null;
}

function CaptainCard({ order }: { order: BuyerErrandOrderDetail }) {
  if (!order.captain) return null;

  return (
    <Card>
      <CardHeader className="p-3">
        <CardTitle>采购团长</CardTitle>
      </CardHeader>
      <CardContent className="flex min-w-0 items-center gap-3 p-3 pt-0">
        <Avatar className="size-11">
          <AvatarImage src={order.captain.avatarUrl} alt={order.captain.name} />
          <AvatarFallback>
            {getAvatarFallback(order.captain.name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-medium">{order.captain.name}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function ProductItemsCard({ items }: { items: BuyerErrandOrderProductItem[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="p-3">
        <CardTitle>商品明细</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 p-3 pt-0">
        {items.map((item, index) => (
          <div key={item.demandItemId} className="flex flex-col gap-2">
            {index > 0 ? <Separator /> : null}
            <ProductItem item={item} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ProductItem({ item }: { item: BuyerErrandOrderProductItem }) {
  const title = item.productTemplate.title;
  const hasPurchaseResult = item.purchasedQuantity !== null;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 gap-3">
        <ManagedImage
          preview
          fit="contain"
          src={item.productTemplate.mainImageUrl}
          alt={title}
          className="size-18 shrink-0 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <p className="break-words font-medium">{title}</p>
          {item.productTemplate.description ? (
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {item.productTemplate.description}
            </p>
          ) : null}
          {item.nonPurchaseReason ? (
            <p className="mt-2 break-words text-sm text-destructive">
              未购买：{item.nonPurchaseReason}
            </p>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 border-y py-2 text-center text-xs">
        <div>
          <dt className="text-muted-foreground">需求</dt>
          <dd className="mt-1 font-medium tabular-nums">
            {item.requiredQuantity} 件
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">采购</dt>
          <dd className="mt-1 font-medium tabular-nums">
            {formatQuantity(item.purchasedQuantity)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">分发</dt>
          <dd className="mt-1 font-medium tabular-nums">
            {formatQuantity(item.distributedQuantity)}
          </dd>
        </div>
      </dl>

      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">实际单价</dt>
        <dd className="text-right tabular-nums">
          {item.actualUnitPriceCents != null
            ? formatPrice(item.actualUnitPriceCents)
            : hasPurchaseResult
              ? "未定价"
              : "待采购"}
        </dd>
        <dt className="text-muted-foreground">单件跑腿费</dt>
        <dd className="text-right tabular-nums">
          {formatPrice(item.serviceFeePerUnitCents)}
        </dd>
        <dt className="font-medium">小计</dt>
        <dd className="text-right font-semibold tabular-nums">
          {hasPurchaseResult ? formatPrice(item.subtotalCents) : "待结算"}
        </dd>
      </dl>
    </div>
  );
}

function AmountSummaryCard({ order }: { order: BuyerErrandOrderDetail }) {
  const amount = getBuyerErrandOrderAmountBreakdown(order);

  return (
    <Card>
      <CardHeader className="p-3">
        <CardTitle>金额汇总</CardTitle>
      </CardHeader>
      <CardContent className="p-3 pt-0">
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">
            {order.totalActualAmountCents === null
              ? "预估商品金额"
              : "商品金额"}
          </dt>
          <dd className="text-right tabular-nums">
            {formatPrice(amount.productAmountCents)}
          </dd>
          <dt className="text-muted-foreground">跑腿费</dt>
          <dd className="text-right tabular-nums">
            {formatPrice(amount.serviceFeeCents)}
          </dd>
          {amount.packagingShareCents > 0 ? (
            <>
              <dt className="text-muted-foreground">分摊包装费</dt>
              <dd className="text-right tabular-nums">
                {formatPrice(amount.packagingShareCents)}
              </dd>
            </>
          ) : null}
          <Separator className="col-span-2 my-1" />
          <dt className="font-medium">合计</dt>
          <dd className="text-right text-base font-semibold tabular-nums text-primary">
            {formatPrice(amount.totalAmountCents)}
          </dd>
        </dl>
      </CardContent>
    </Card>
  );
}

function OrderTimelinePanel({
  open,
  onOpenChange,
  order,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: BuyerErrandOrderDetail;
}) {
  const timeline = buildBuyerErrandOrderTimeline(order);

  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
      className="overflow-hidden rounded-lg border bg-card"
    >
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="group h-12 w-full justify-between rounded-none px-3 hover:bg-muted/50 aria-expanded:bg-transparent aria-expanded:text-foreground"
        >
          <span className="flex min-w-0 items-center gap-2">
            <RiTimeLine data-icon="inline-start" aria-hidden="true" />
            <span className="truncate">订单节点</span>
          </span>
          <RiArrowDownSLine
            aria-hidden="true"
            className="size-5 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none group-data-[state=open]:rotate-180"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t px-3 pt-2">
          {timeline.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
              <RiFileList3Line className="size-4" aria-hidden="true" />
              <p>暂无订单节点</p>
            </div>
          ) : (
            timeline.map((item, index) => {
              const isCancelledNode =
                order.status === "cancelled" && index === timeline.length - 1;
              return (
                <div
                  key={`${item.label}-${item.timestamp}`}
                  className="flex gap-3"
                >
                  <div className="flex flex-col items-center">
                    <span
                      className={
                        isCancelledNode
                          ? "flex size-7 items-center justify-center rounded-full bg-destructive/10 text-destructive"
                          : "flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary"
                      }
                    >
                      {isCancelledNode ? (
                        <RiCloseCircleLine
                          className="size-4"
                          aria-hidden="true"
                        />
                      ) : (
                        <RiCheckboxCircleLine
                          className="size-4"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    {index < timeline.length - 1 ? (
                      <span className="min-h-8 w-px flex-1 bg-border" />
                    ) : null}
                  </div>
                  <div className="min-w-0 pb-3">
                    <p className="font-medium">{item.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                      {formatDateTime(item.timestamp)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function formatQuantity(value: number | null): string {
  return value === null ? "待处理" : `${value} 件`;
}

const buyerErrandDateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatDateTime(value: string): string {
  return buyerErrandDateTimeFormatter.format(new Date(value));
}

function getAvatarFallback(name: string): string {
  return Array.from(name.trim())[0] || "团";
}

export function BuyerErrandOrderDetailView(
  props: Parameters<typeof BuyerErrandOrderDetailViewContent>[0],
) {
  return (
    <BuyerErrandOrderDetailViewContent
      key={`${props.order.id}:${props.order.lifecycleRound ?? "1"}`}
      {...props}
    />
  );
}
