"use client";

import type { ReactNode } from "react";
import Link from "@/components/mobile-link";
import { RiArrowRightSLine } from "@remixicon/react";
import { isLarkClientEnvironment } from "@sast-shop/api";
import { isFeishuAppLinkUrl } from "@sast-shop/domain";
import { Button } from "@workspace/ui/components/button";
import { Separator } from "@workspace/ui/components/separator";
import { BrandIllustration } from "./brand-illustration";
import { ListedGoodsIcon } from "./listed-goods-icon";
import { useProfileDialogs } from "./profile-dialogs-provider";
import { useTransactionAgreement } from "./transaction-agreement-provider";

export function ProfileManagementClient({
  feedbackFormUrl,
}: {
  feedbackFormUrl: string | null;
}) {
  const { openAddressDialog, openPaymentPreferenceDialog, openQrCodeDialog } =
    useProfileDialogs();
  const { openAgreement } = useTransactionAgreement();

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="常用功能"
        className="grid grid-cols-4 gap-1 rounded-2xl border border-border/60 bg-card p-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <ProfileTileLink
          title="我的上架"
          icon={<ListedGoodsIcon />}
          href="/profile/goods"
        />
        <ProfileTileButton
          title="收款码"
          icon={<BrandIllustration name="collection" size={32} />}
          onClick={openQrCodeDialog}
        />
        <ProfileTileButton
          title="地址簿"
          icon={<BrandIllustration name="address" size={32} />}
          onClick={openAddressDialog}
        />
        <ProfileTileLink
          title="人脸录入"
          icon={<BrandIllustration name="face" size={32} />}
          href="/profile/face"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div role="group" aria-label="支付设置">
          <ProfileMenuButton
            title="默认支付方式"
            icon={<BrandIllustration name="wallet" size={28} />}
            onClick={openPaymentPreferenceDialog}
          />
        </div>
        <Separator className="ml-16 w-auto bg-border/60" />
        <div role="group" aria-label="协议与帮助">
          <ProfileMenuButton
            title="交易协议"
            icon={<BrandIllustration name="transaction-agreement" size={28} />}
            onClick={openAgreement}
          />
          {feedbackFormUrl ? (
            <ProfileMenuLink
              title="帮助与反馈"
              icon={<BrandIllustration name="help" size={28} />}
              href={feedbackFormUrl}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ProfileTileLink({
  title,
  icon,
  href,
}: {
  title: string;
  icon: ReactNode;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-center transition-colors hover:bg-accent/50 active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-9 items-center justify-center">{icon}</span>
      <span className="text-xs font-medium leading-4">{title}</span>
    </Link>
  );
}

function ProfileTileButton({
  title,
  icon,
  onClick,
}: {
  title: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-center transition-colors hover:bg-accent/50 active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-9 items-center justify-center">{icon}</span>
      <span className="text-xs font-medium leading-4">{title}</span>
    </button>
  );
}

function ProfileMenuLink({
  title,
  icon,
  href,
}: {
  title: string;
  icon: ReactNode;
  href: string;
}) {
  return (
    <Button
      variant="ghost"
      size="lg"
      className="h-auto min-h-14 w-full justify-start gap-4 rounded-none px-4 py-2.5"
      asChild
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (!isLarkClientEnvironment(window.h5sdk)) return;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          window.location.assign(
            isFeishuAppLinkUrl(href)
              ? href
              : `https://applink.feishu.cn/client/web_url/open?mode=window&url=${encodeURIComponent(href)}`,
          );
        }}
      >
        <span className="flex size-10 shrink-0 items-center justify-center">
          {icon}
        </span>
        <span className="flex-1 text-left font-medium">{title}</span>
        <RiArrowRightSLine className="size-5 text-muted-foreground" />
      </a>
    </Button>
  );
}

function ProfileMenuButton({
  title,
  icon,
  onClick,
}: {
  title: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="lg"
      className="h-auto min-h-14 w-full justify-start gap-4 rounded-none px-4 py-2.5"
      onClick={onClick}
    >
      <span className="flex size-10 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="flex-1 text-left font-medium">{title}</span>
      <RiArrowRightSLine className="size-5 text-muted-foreground" />
    </Button>
  );
}
