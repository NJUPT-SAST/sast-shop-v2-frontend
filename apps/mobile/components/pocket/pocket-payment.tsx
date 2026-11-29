"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPocketPayment, payBill } from "@sast-shop/api";
import { Button } from "@workspace/ui/components/button";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { PaymentBillCard } from "../payment-bill-card";
import { PaymentDialog, type PaymentDialogStatus } from "../payment-dialog";
import { MobileFixedFooter } from "../mobile-fixed-footer";
import { pocketStatusLabel } from "@/lib/pocket";
import { readDefaultPaymentPlatform } from "@/lib/payment-preferences";
import {
  PocketError,
  PocketLoading,
  PocketNotice,
  usePocketAction,
  usePocketOptions,
  usePocketPolling,
  usePocketResource,
} from "./shared";

function PocketPaymentContent({
  pocketId,
  initiallyOpen = false,
  lifecycleRound,
  hideCancelledAlert = false,
  onChanged,
}: {
  pocketId: string;
  initiallyOpen?: boolean;
  lifecycleRound?: string;
  hideCancelledAlert?: boolean;
  onChanged?: () => void;
}) {
  const activePocketId = useRef<string | null>(null);
  useEffect(() => {
    activePocketId.current = pocketId;
    return () => {
      activePocketId.current = null;
    };
  }, [pocketId]);
  const options = usePocketOptions();
  const result = usePocketResource(
    useCallback(
      () => getPocketPayment(pocketId, { ...options, lifecycleRound }),
      [pocketId, options, lifecycleRound],
    ),
  );
  const action = usePocketAction({
    transaction: true,
    reconcile: async () => {
      if (activePocketId.current !== pocketId) return false;
      const latest = await result.refreshFresh();
      if (latest && activePocketId.current === pocketId) onChanged?.();
      return Boolean(latest);
    },
  });
  const [open, setOpen] = useState(initiallyOpen);
  // A route change or failed refresh must not expose a previous payable snapshot.
  const payment =
    result.data?.pocket.id === pocketId &&
    (result.data.pocket.lifecycleRound ?? "1") === (lifecycleRound ?? "1")
      ? result.data
      : null;
  const bill = payment?.bill;
  const cancelled = Boolean(
    payment && ["cancelled", "cancelling"].includes(payment.pocket.status),
  );
  usePocketPolling(
    result.refresh,
    Boolean(
      payment &&
      (["publishing", "collecting", "cancelling"].includes(
        payment.pocket.status,
      ) ||
        bill?.status === "submitted"),
    ),
  );
  const canPay = Boolean(
    !result.error &&
    !action.pending &&
    !payment?.isOwner &&
    payment?.pocket.status === "collecting" &&
    bill?.status === "unpaid" &&
    bill.updatedAt &&
    payment.qrContent,
  );
  const qrCodes =
    canPay && payment
      ? { wechat: payment.qrContent, alipay: payment.alipayQrContent }
      : {};
  const unavailableMessage =
    result.error ||
    action.error ||
    (action.pending
      ? "支付结果尚未确认，请重新加载核实后再操作"
      : cancelled
        ? "活动已取消或正在取消，请勿继续转账"
        : payment?.isOwner
          ? "你是收款人，无需向自己转账"
          : bill?.status === "completed"
            ? "已确认到账，本次分摊已完成"
            : "账单或收款码尚未准备好，请刷新重试");
  const suppressDialog = Boolean(
    bill?.status === "completed" || cancelled || payment?.isOwner,
  );
  const dialogOpen = open && !suppressDialog;
  const dialogStatus: PaymentDialogStatus =
    result.error || action.pending || cancelled || payment?.isOwner
      ? "error"
      : !payment
        ? "loading"
        : bill?.status === "submitted"
          ? "submitted"
          : canPay
            ? "ready"
            : "error";
  function changeOpen(nextOpen: boolean) {
    if (action.busy) return;
    setOpen(nextOpen);
  }
  return (
    <section aria-label="我的分摊账单" className="flex min-w-0 flex-col gap-3">
      <PocketError
        message={result.error || action.error}
        retry={action.pending ? action.recover : result.refresh}
      />
      {!payment && !result.error ? <PocketLoading /> : null}
      {bill && !payment?.isOwner ? <PaymentBillCard bill={bill} /> : null}
      {cancelled ? (
        hideCancelledAlert ? null : (
          <Alert>
            <AlertDescription>
              活动{pocketStatusLabel(payment!.pocket.status)}
              ，请勿转账；已付款请联系收款人核对
            </AlertDescription>
          </Alert>
        )
      ) : payment?.isOwner ? (
        <PocketNotice>你是收款人，无需向自己转账</PocketNotice>
      ) : result.error && payment ? (
        <p role="status" className="text-sm leading-6 text-muted-foreground">
          暂时无法核实最新账单状态，请重新加载后再付款
        </p>
      ) : payment && !bill && !payment.isOwner ? (
        <p className="text-sm text-muted-foreground">
          账单暂未就绪，请稍后刷新
        </p>
      ) : null}
      {canPay ? (
        <MobileFixedFooter>
          <Button
            size="touch"
            className="w-full"
            disabled={action.busy}
            onClick={() => changeOpen(true)}
          >
            去付款
          </Button>
        </MobileFixedFooter>
      ) : null}
      <PaymentDialog
        key={`${pocketId}:${lifecycleRound ?? "1"}:${bill?.id ?? "loading"}:${bill?.updatedAt ?? ""}`}
        open={dialogOpen}
        onOpenChange={changeOpen}
        amountCents={bill?.amountCents ?? 0}
        payeeName={payment?.payee?.name ?? bill?.payee?.name ?? null}
        payeeAvatarUrl={
          payment?.payee?.avatarUrl ?? bill?.payee?.avatarUrl ?? null
        }
        verifyCode={bill?.verifyCode ?? ""}
        qrCodes={qrCodes}
        defaultPlatform={readDefaultPaymentPlatform()}
        allowedPlatforms={qrCodes.alipay ? ["wechat", "alipay"] : ["wechat"]}
        dismissible={!action.busy}
        status={dialogStatus}
        errorMessage={unavailableMessage}
        submitting={action.busy}
        onPay={async (platform) => {
          if (!canPay || !qrCodes[platform] || !bill?.updatedAt) return;
          const updatedAt = bill.updatedAt;
          await action.run(
            `pay:${bill.id}:${bill.lifecycleRound ?? "1"}:${updatedAt}`,
            async () => {
              if (activePocketId.current !== pocketId) return;
              await payBill(
                {
                  billId: bill.id,
                  lifecycleRound: bill.lifecycleRound,
                  updatedAt,
                  channel: platform,
                },
                options,
              );
              if (activePocketId.current !== pocketId) return;
              const latest = await result.refreshFresh();
              if (latest && activePocketId.current === pocketId) onChanged?.();
            },
          );
        }}
        onCancelPayment={() => changeOpen(false)}
        onRetry={action.pending ? action.recover : result.refresh}
      />
    </section>
  );
}

export function PocketPaymentSection(
  props: Parameters<typeof PocketPaymentContent>[0] & { paymentRound?: string },
) {
  const currentRound = props.lifecycleRound ?? "1";
  const [reviewedRound, setReviewedRound] = useState<string | null>(null);
  const staleLink =
    props.initiallyOpen &&
    (props.paymentRound
      ? props.paymentRound !== currentRound
      : BigInt(currentRound) > 1n);
  if (staleLink && reviewedRound !== currentRound) {
    return (
      <Alert className="border-[var(--badge-warning-border)] bg-[var(--badge-warning)] text-[var(--badge-warning-foreground)]">
        <AlertDescription className="flex flex-col gap-3 leading-6 text-current">
          <p className="tabular-nums">
            此付款入口未对应当前处理轮次。活动已重新处理，现在是第{" "}
            {currentRound}{" "}
            轮。请先核对上方活动、金额及之前的转账记录，再查看本轮账单；请勿重复付款。
          </p>
          <Button
            variant="outline"
            size="touch"
            className="text-foreground"
            onClick={() => setReviewedRound(currentRound)}
          >
            已核对，查看本轮账单
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <PocketPaymentContent
      key={`${props.pocketId}:${currentRound}`}
      {...props}
    />
  );
}
