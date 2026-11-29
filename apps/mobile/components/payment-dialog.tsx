"use client";

import { useRef, useState, type TouchEvent } from "react";
import { BrandIllustration } from "@/components/brand-illustration";
import {
  RiAlipayLine,
  RiCheckboxCircleLine,
  RiDownload2Line,
  RiQrScan2Line,
  RiUser3Line,
  RiWechatPayLine,
} from "@remixicon/react";
import { formatPrice } from "@sast-shop/domain";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Button } from "@workspace/ui/components/button";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { PaymentCodeHelp } from "@workspace/ui/components/payment-code-help";
import { Empty } from "@workspace/ui/components/empty";
import { LoadFailure } from "@/components/load-failure";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@workspace/ui/components/responsive-dialog";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";

import {
  getAlipayPaymentUrl,
  openAlipayPayment,
  openPaymentScanner,
} from "@/lib/payment-app-links";
import type { PaymentPlatform } from "@/lib/payment-preferences";
import { PaymentQrCode } from "./payment-qr-code";

export type PaymentDialogStatus = "loading" | "ready" | "submitted" | "error";

export type PaymentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amountCents: number;
  payeeName: string | null;
  payeeAvatarUrl?: string | null;
  verifyCode: string;
  qrCodes: Partial<Record<PaymentPlatform, string>>;
  defaultPlatform: PaymentPlatform;
  status: PaymentDialogStatus;
  errorMessage?: string;
  submitting?: boolean;
  allowedPlatforms?: readonly PaymentPlatform[];
  dismissible?: boolean;
  onPay: (platform: PaymentPlatform) => void | Promise<void>;
  onCancelPayment: () => void;
  onRetry?: () => void;
};

const PAYMENT_PLATFORMS: Array<{
  platform: PaymentPlatform;
  label: string;
  scannerLabel: string;
  icon: typeof RiWechatPayLine;
}> = [
  {
    platform: "wechat",
    label: "微信支付",
    scannerLabel: "微信",
    icon: RiWechatPayLine,
  },
  {
    platform: "alipay",
    label: "支付宝",
    scannerLabel: "支付宝",
    icon: RiAlipayLine,
  },
];

const DEFAULT_ALLOWED_PLATFORMS = ["wechat", "alipay"] as const;

export function PaymentDialog({
  open,
  onOpenChange,
  dismissible = true,
  ...props
}: PaymentDialogProps) {
  return (
    <ResponsiveDialog
      forceDrawer
      open={open}
      onOpenChange={onOpenChange}
      dismissible={dismissible}
    >
      {open ? (
        <PaymentDialogBody
          key={`${props.defaultPlatform}:${(props.allowedPlatforms ?? DEFAULT_ALLOWED_PLATFORMS).join(",")}`}
          {...props}
        />
      ) : null}
    </ResponsiveDialog>
  );
}

function PaymentDialogBody({
  amountCents,
  payeeName,
  payeeAvatarUrl,
  verifyCode,
  qrCodes,
  defaultPlatform,
  status,
  errorMessage,
  submitting = false,
  allowedPlatforms = DEFAULT_ALLOWED_PLATFORMS,
  onPay,
  onCancelPayment,
  onRetry,
}: Omit<PaymentDialogProps, "open" | "onOpenChange">) {
  const platforms = PAYMENT_PLATFORMS.filter((item) =>
    allowedPlatforms.includes(item.platform),
  );
  const [platform, setPlatform] = useState<PaymentPlatform>(
    allowedPlatforms.includes(defaultPlatform)
      ? defaultPlatform
      : (platforms[0]?.platform ?? defaultPlatform),
  );
  const [savedPlatforms, setSavedPlatforms] = useState<
    Partial<Record<PaymentPlatform, boolean>>
  >({});
  const [attemptedPlatforms, setAttemptedPlatforms] = useState<
    Partial<Record<PaymentPlatform, boolean>>
  >({});
  const [attemptedAlipayContent, setAttemptedAlipayContent] = useState<
    string | null
  >(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const qrCanvasRefs = useRef<
    Partial<Record<PaymentPlatform, HTMLCanvasElement | null>>
  >({});
  const qrCodeContent = qrCodes[platform];
  const hasQrCode =
    allowedPlatforms.includes(platform) && Boolean(qrCodeContent);

  function openAlipay() {
    if (
      platform !== "alipay" ||
      !hasQrCode ||
      !qrCodeContent ||
      submitting ||
      status !== "ready"
    )
      return;

    try {
      openAlipayPayment(qrCodeContent);
      setAttemptedAlipayContent(qrCodeContent);
    } catch {
      toast.error("无法打开支付宝，请保存收款码后扫码支付");
    }
  }

  function openScanner() {
    if (!qrCodeContent) {
      toast.error("当前支付方式暂无收款码");
      return;
    }

    try {
      openPaymentScanner(platform);
      setAttemptedPlatforms((current) => ({ ...current, [platform]: true }));
    } catch {
      toast.error("无法打开支付 App，请手动打开扫一扫");
    }
  }

  function saveQrCode() {
    const canvas = qrCanvasRefs.current[platform];

    if (!canvas) {
      toast.error("当前支付方式暂无可保存的收款码");
      return;
    }

    const platformLabel = PAYMENT_PLATFORMS.find(
      (item) => item.platform === platform,
    )?.label;
    const link = document.createElement("a");

    link.href = canvas.toDataURL("image/png");
    link.download = `${platformLabel ?? "支付"}收款码.png`;
    link.click();
    setSavedPlatforms((current) => ({ ...current, [platform]: true }));
    toast.success("已发起保存，请在系统提示中确认");
  }

  function handlePay() {
    if (!hasQrCode || submitting || status !== "ready") {
      return;
    }

    try {
      void Promise.resolve(onPay(platform)).catch((error: unknown) => {
        toast.error(
          error instanceof Error ? error.message : "支付提交失败，请稍后再试",
        );
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "支付提交失败，请稍后再试",
      );
    }
  }

  function switchPlatform(direction: 1 | -1) {
    const currentIndex = platforms.findIndex(
      (item) => item.platform === platform,
    );
    const nextIndex = currentIndex + direction;
    const nextPlatform = platforms[nextIndex]?.platform;

    if (nextPlatform) {
      selectPlatform(nextPlatform);
    }
  }

  function selectPlatform(nextPlatform: PaymentPlatform) {
    if (nextPlatform === platform || !allowedPlatforms.includes(nextPlatform))
      return;
    setPlatform(nextPlatform);
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];

    if (!touch) {
      return;
    }

    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    const touch = event.changedTouches[0];

    touchStartRef.current = null;

    if (!start || !touch) {
      return;
    }

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;

    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.4) {
      return;
    }

    switchPlatform(deltaX < 0 ? 1 : -1);
  }

  return (
    <ResponsiveDialogContent className="max-h-[min(92dvh,calc(100dvh-var(--mobile-safe-top,env(safe-area-inset-top,0px))-0.5rem))] overflow-hidden">
      <ResponsiveDialogHeader className="py-2.5">
        <ResponsiveDialogTitle className="text-lg">支付</ResponsiveDialogTitle>
        <ResponsiveDialogDescription className="sr-only">
          支付状态
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>

      <div
        data-vaul-no-drag
        className="app-scrollbar flex min-h-0 flex-col overflow-y-auto overscroll-contain px-4 py-1"
      >
        {status === "loading" ? <PaymentDialogSkeleton /> : null}
        {status === "error" ? (
          onRetry ? (
            <LoadFailure
              title="支付账单加载失败"
              description={
                errorMessage ?? "请稍后重试，或联系收款人确认收款信息。"
              }
              onRetry={onRetry}
            />
          ) : (
            <LoadFailure
              title="支付账单加载失败"
              description={
                errorMessage ?? "请稍后重试，或联系收款人确认收款信息。"
              }
            />
          )
        ) : null}
        {status === "submitted" ? (
          <Empty
            icon={
              <RiCheckboxCircleLine
                className="size-5 text-primary"
                aria-hidden="true"
              />
            }
            title="已提交支付确认"
            description="账单已进入待确认收款状态，请等待收款人核验。"
          />
        ) : null}
        {status === "ready" ? (
          <div className="flex flex-col gap-2.5">
            <PaymentBillSummary
              amountCents={amountCents}
              payeeName={payeeName}
              payeeAvatarUrl={payeeAvatarUrl}
              verifyCode={verifyCode}
            />
            <Tabs
              value={platform}
              onValueChange={(value) =>
                selectPlatform(value as PaymentPlatform)
              }
              className="min-h-0 flex-col"
            >
              <TabsList
                className={cn(
                  "grid w-full",
                  platforms.length === 1 ? "grid-cols-1" : "grid-cols-2",
                )}
              >
                {platforms.map(({ platform: value, label, icon: Icon }) => (
                  <TabsTrigger key={value} value={value}>
                    <Icon
                      data-icon="inline-start"
                      aria-hidden="true"
                      className={
                        value === "wechat" ? "text-[#07c160]" : "text-[#1677ff]"
                      }
                    />
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {platforms.map(({ platform: value, label, scannerLabel }) => {
                const panelQrCodeContent = qrCodes[value];
                const panelHasQrCode = Boolean(panelQrCodeContent);
                const panelQrSaved = Boolean(savedPlatforms[value]);
                const panelScannerAttempted = Boolean(
                  attemptedPlatforms[value],
                );
                const canOpenAlipay =
                  value === "alipay" &&
                  Boolean(
                    panelQrCodeContent &&
                    getAlipayPaymentUrl(panelQrCodeContent),
                  );

                return (
                  <TabsContent
                    key={value}
                    value={value}
                    className="mt-2 motion-safe:animate-overlay-in"
                  >
                    <div
                      className="flex flex-col gap-3"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={handleTouchEnd}
                      onTouchCancel={() => {
                        touchStartRef.current = null;
                      }}
                    >
                      <div
                        className={cn(
                          "flex flex-col items-center gap-2.5",
                          panelHasQrCode && "rounded-lg bg-muted p-2.5",
                        )}
                      >
                        {panelQrCodeContent ? (
                          <PaymentQrCode
                            content={panelQrCodeContent}
                            channel={value}
                            size={164}
                            canvasRef={(canvas) => {
                              qrCanvasRefs.current[value] = canvas;
                            }}
                          />
                        ) : (
                          <Empty
                            illustration={
                              <BrandIllustration name="collection" size={80} />
                            }
                            title="暂无收款码"
                            description={`收款人还没有配置${label}收款码。`}
                          />
                        )}
                      </div>

                      <div className="grid gap-2">
                        {canOpenAlipay ? (
                          <>
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={submitting}
                              onClick={openAlipay}
                            >
                              <RiAlipayLine
                                data-icon="inline-start"
                                aria-hidden="true"
                                className="text-[#1677ff]"
                              />
                              打开支付宝付款
                            </Button>
                            {attemptedAlipayContent === panelQrCodeContent ? (
                              <p className="text-center text-xs text-muted-foreground">
                                已尝试打开支付宝，未跳转可保存收款码后扫码
                              </p>
                            ) : null}
                          </>
                        ) : null}
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="min-w-0 px-2"
                            disabled={!panelHasQrCode}
                            onClick={saveQrCode}
                          >
                            {panelQrSaved ? (
                              <RiCheckboxCircleLine
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            ) : (
                              <RiDownload2Line
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            )}
                            {panelQrSaved ? "收款码已保存" : "保存收款码"}
                          </Button>
                          <Button
                            type="button"
                            variant={panelQrSaved ? "secondary" : "outline"}
                            className="min-w-0 px-2"
                            disabled={!panelHasQrCode || !panelQrSaved}
                            onClick={openScanner}
                          >
                            {panelScannerAttempted ? (
                              <RiCheckboxCircleLine
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            ) : (
                              <RiQrScan2Line
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            )}
                            {panelScannerAttempted
                              ? `已尝试打开${scannerLabel}`
                              : `打开${scannerLabel}扫一扫`}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                );
              })}
            </Tabs>
          </div>
        ) : null}
      </div>

      {status === "ready" ? (
        <ResponsiveDialogFooter className="border-t">
          <Button
            type="button"
            variant="outline"
            className="!flex-none px-4"
            disabled={submitting}
            onClick={onCancelPayment}
          >
            稍后支付
          </Button>
          <Button
            type="button"
            className="tabular-nums"
            disabled={!hasQrCode || submitting}
            onClick={handlePay}
          >
            {submitting ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RiCheckboxCircleLine
                data-icon="inline-start"
                aria-hidden="true"
              />
            )}
            {submitting ? "提交中" : `我已支付 · ${formatPrice(amountCents)}`}
          </Button>
        </ResponsiveDialogFooter>
      ) : status === "submitted" ? (
        <ResponsiveDialogFooter className="border-t">
          <Button type="button" disabled={submitting} onClick={onCancelPayment}>
            完成
          </Button>
        </ResponsiveDialogFooter>
      ) : status === "error" ? (
        <ResponsiveDialogFooter className="border-t">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={onCancelPayment}
          >
            关闭
          </Button>
        </ResponsiveDialogFooter>
      ) : null}
    </ResponsiveDialogContent>
  );
}

function PaymentDialogSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="space-y-1.5 rounded-lg bg-muted/70 p-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex min-h-9 items-center justify-between gap-3"
          >
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-5 w-24" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="h-10 rounded-md" />
        <Skeleton className="h-10 rounded-md" />
      </div>
      <div className="flex flex-col items-center gap-2.5 rounded-lg bg-muted p-3">
        <Skeleton className="size-40 rounded-lg" />
        <Skeleton className="h-5 w-32 rounded-full" />
      </div>
    </div>
  );
}

function PaymentBillSummary({
  amountCents,
  payeeName,
  payeeAvatarUrl,
  verifyCode,
}: {
  amountCents: number;
  payeeName: string | null;
  payeeAvatarUrl?: string | null;
  verifyCode: string;
}) {
  const isShortVerifyCode = verifyCode.length <= 8;
  const name = payeeName?.trim();

  return (
    <dl className="shrink-0 divide-y divide-border/70 rounded-lg bg-muted/70 px-3">
      <div className="flex min-h-9 items-center justify-between gap-4 py-1">
        <dt className="shrink-0 text-sm text-muted-foreground">金额</dt>
        <dd className="text-lg font-semibold tabular-nums text-primary">
          {formatPrice(amountCents)}
        </dd>
      </div>
      <div className="flex min-h-9 items-center justify-between gap-4 py-1">
        <dt className="shrink-0 text-sm text-muted-foreground">收款人</dt>
        <dd className="flex min-w-0 items-center justify-end gap-2 text-sm font-medium">
          <Avatar className="size-6" aria-hidden="true">
            <AvatarImage src={payeeAvatarUrl || undefined} alt="" />
            <AvatarFallback className="bg-background text-xs">
              {name ? Array.from(name)[0] : <RiUser3Line className="size-4" />}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 break-all text-right">
            {name || "未提供姓名"}
          </span>
        </dd>
      </div>

      <div className="flex min-h-10 items-center justify-between gap-4 py-1">
        <dt className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-muted-foreground">
          付款标识码
          <PaymentCodeHelp presentation="drawer" />
        </dt>
        <dd className="flex min-w-0 items-center justify-end gap-1">
          <span
            className={cn(
              "min-w-0 break-all text-right font-mono font-semibold tabular-nums",
              isShortVerifyCode
                ? "text-lg tracking-[0.15em]"
                : "text-base leading-6 tracking-normal",
            )}
          >
            {verifyCode}
          </span>
          {verifyCode ? (
            <CopyButton value={verifyCode} label="付款标识码" />
          ) : null}
        </dd>
      </div>
    </dl>
  );
}
