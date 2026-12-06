"use client";

import type { ComponentType, MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RiAddLine } from "@remixicon/react";
import { AdminEntry } from "./admin/admin-entry";
import { Button } from "@workspace/ui/components/button";
import { SastShopMark } from "@workspace/ui/components/sast-shop-mark";
import {
  SastGroupMark,
  SastOrdersMark,
  SastProfileMark,
} from "@workspace/ui/components/sast-module-marks";
import { routeToMainTab, useMainTab, type MainTab } from "./main-tab-context";

interface DesktopNavItem {
  id: MainTab;
  label: string;
  href: "/shop" | "/group" | "/orders" | "/profile";
  icon: ComponentType<{ className?: string }>;
}

const navItems: DesktopNavItem[] = [
  { id: "shop", label: "商城", href: "/shop", icon: SastShopMark },
  { id: "group", label: "团购", href: "/group", icon: SastGroupMark },
  { id: "orders", label: "订单", href: "/orders", icon: SastOrdersMark },
  { id: "profile", label: "我的", href: "/profile", icon: SastProfileMark },
];

export function DesktopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const mainTab = useMainTab();
  const activeTab = mainTab?.activeTab ?? "shop";

  function handleNavClick(
    event: MouseEvent<HTMLAnchorElement>,
    tabId: MainTab,
    isActive: boolean,
  ) {
    if (!mainTab) return;
    if (isActive && pathname === "/") {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    mainTab.setActiveTab(tabId);
    if (pathname === "/") return;
    if (routeToMainTab(pathname) !== null) {
      router.replace("/");
      return;
    }
    router.push("/");
  }

  return (
    <nav
      aria-label="主导航"
      className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-4 lg:px-3"
    >
      {navItems.map((item) => {
        const isActive =
          pathname === "/"
            ? activeTab === item.id
            : pathname.startsWith(item.href);
        const Icon = item.icon;

        return (
          <Button
            key={item.label}
            variant="ghost"
            size="lg"
            className={
              isActive
                ? "min-h-11 w-full justify-center rounded-xl bg-primary/10 px-2 font-semibold text-primary hover:bg-primary/15 hover:text-primary lg:justify-start lg:px-3"
                : "min-h-11 w-full justify-center rounded-xl px-2 text-muted-foreground hover:text-foreground lg:justify-start lg:px-3"
            }
            asChild
          >
            <Link
              href={item.href}
              prefetch
              replace={routeToMainTab(pathname) !== null}
              aria-label={item.label}
              title={item.label}
              aria-current={isActive ? "page" : undefined}
              onClick={(event) => handleNavClick(event, item.id, isActive)}
            >
              <Icon className="size-5" />
              <span className="hidden truncate lg:inline">{item.label}</span>
            </Link>
          </Button>
        );
      })}
      <div className="mt-auto flex flex-col gap-1.5 pt-6">
        <AdminEntry />
        <Button
          className="min-h-11 w-full rounded-xl px-2 shadow-xs lg:justify-start lg:px-3"
          asChild
        >
          <Link
            href="/publish/spot"
            aria-label="上架现货"
            title="上架现货"
            aria-current={
              pathname.startsWith("/publish/spot") ? "page" : undefined
            }
          >
            <RiAddLine className="size-5" />
            <span className="hidden lg:inline">上架现货</span>
          </Link>
        </Button>
      </div>
    </nav>
  );
}
