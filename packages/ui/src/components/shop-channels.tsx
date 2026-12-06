"use client";

import { useState, type ReactNode } from "react";
import { RiTeamLine } from "@remixicon/react";
import { Button } from "#components/button";
import {
  DisplayTabBar,
  DisplayTabPanel,
  type DisplayTabOption,
} from "#components/display-tabs";
import { Empty } from "#components/empty";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "#components/responsive-dialog";
import { cn } from "#lib/utils";

export const SHOP_CHANNELS = [
  { id: "market", label: "集市" },
  { id: "official", label: "官方" },
  { id: "secondhand", label: "闲置" },
  { id: "token", label: "Token" },
] as const;

export type ShopChannelId = (typeof SHOP_CHANNELS)[number]["id"];

const SHOP_CHANNEL_OPTIONS: readonly DisplayTabOption<ShopChannelId>[] =
  SHOP_CHANNELS.map(({ id, label }) => ({ value: id, label }));

export function ShopChannelBar({
  value,
  onValueChange,
  variant = "mobile",
  className,
}: {
  value: ShopChannelId;
  onValueChange: (channel: ShopChannelId) => void;
  variant?: "mobile" | "desktop";
  className?: string;
}) {
  return (
    <DisplayTabBar
      items={SHOP_CHANNEL_OPTIONS}
      value={value}
      onValueChange={onValueChange}
      ariaLabel="商城频道"
      variant={variant}
      className={className}
    />
  );
}

export function ShopChannelPanel({
  channel,
  children,
  className,
}: {
  channel: ShopChannelId;
  children: ReactNode;
  className?: string;
}) {
  return (
    <DisplayTabPanel
      value={channel}
      items={SHOP_CHANNEL_OPTIONS}
      className={className}
    >
      {children}
    </DisplayTabPanel>
  );
}

export function ShopChannelComingSoon({
  illustration,
  icon,
  discussionGroupUrl,
  onConfirmJoin,
  className,
}: {
  illustration?: ReactNode;
  icon?: ReactNode;
  discussionGroupUrl?: string | null;
  onConfirmJoin?: (url: string) => void;
  className?: string;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  function handleConfirmJoin() {
    if (!discussionGroupUrl) return;
    setConfirmOpen(false);
    if (onConfirmJoin) {
      onConfirmJoin(discussionGroupUrl);
    } else {
      window.open(discussionGroupUrl, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <>
      <Empty
        className={cn("flex-1 py-16", className)}
        illustration={illustration}
        icon={
          illustration
            ? undefined
            : (icon ?? <RiTeamLine className="size-5" aria-hidden="true" />)
        }
        title="功能开发中，敬请期待"
        action={
          discussionGroupUrl ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(true)}
            >
              加入我们
            </Button>
          ) : undefined
        }
      />

      {discussionGroupUrl ? (
        <ResponsiveDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <ResponsiveDialogContent className="md:max-w-sm">
            <ResponsiveDialogHeader>
              <ResponsiveDialogTitle>加入 Shop 需求讨论群</ResponsiveDialogTitle>
              <ResponsiveDialogDescription>
                确认打开飞书加入 Shop 需求讨论群吗
              </ResponsiveDialogDescription>
            </ResponsiveDialogHeader>
            <ResponsiveDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmOpen(false)}
              >
                暂不加入
              </Button>
              <Button type="button" onClick={handleConfirmJoin}>
                确认加入
              </Button>
            </ResponsiveDialogFooter>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      ) : null}
    </>
  );
}
