"use client";

import Link from "@/components/mobile-link";
import {
  useMobilePathname as usePathname,
  useMobileRouter as useRouter,
} from "./mobile-navigation-feedback";
import { useRef, type MouseEvent } from "react";
import { SastShopMark } from "@workspace/ui/components/sast-shop-mark";
import {
  SastGroupMark,
  SastOrdersMark,
  SastProfileMark,
} from "@workspace/ui/components/sast-module-marks";
import { cn } from "@workspace/ui/lib/utils";
import { routeToMainTab, useMainTab, type MainTab } from "./main-tab-context";
import { useMobileScroll } from "./mobile-scroll-context";
import { MobilePublishEntry } from "./mobile-publish-entry";

const navItems = [
  { id: "shop", label: "商城", href: "/shop", icon: SastShopMark },
  { id: "group", label: "团购", href: "/group", icon: SastGroupMark },
  { id: "orders", label: "订单", href: "/orders", icon: SastOrdersMark },
  { id: "profile", label: "我的", href: "/profile", icon: SastProfileMark },
] as const;

const NAV_CLICK_DEBOUNCE_MS = 350;

export function MobileBottomNav({ hidden = false }: { hidden?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const mainTab = useMainTab();
  const lastCurrentRoutePressAtRef = useRef(0);
  const { handleCurrentRoutePress, scrollToTop } = useMobileScroll();

  function handleNavClick(
    event: MouseEvent<HTMLAnchorElement>,
    tabId: MainTab,
    isActive: boolean,
  ) {
    if (isActive) {
      const now = Date.now();
      event.preventDefault();

      if (now - lastCurrentRoutePressAtRef.current < NAV_CLICK_DEBOUNCE_MS) {
        return;
      }

      lastCurrentRoutePressAtRef.current = now;
      handleCurrentRoutePress();
      return;
    }

    scrollToTop();
    if (mainTab && (pathname === "/" || routeToMainTab(pathname) !== null)) {
      event.preventDefault();
      mainTab.setActiveTab(tabId);
      if (pathname !== "/") {
        router.replace("/");
      }
    }
  }

  return (
    <nav
      aria-label="主导航"
      data-translucent="card"
      hidden={hidden}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border/60 bg-card/88 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
    >
      <div className="mx-auto flex h-16 w-full max-w-md items-center justify-around px-2">
        {navItems.slice(0, 2).map((item) => (
          <NavLink
            key={item.href}
            item={item}
            pathname={pathname}
            activeTab={mainTab?.activeTab ?? "shop"}
            onNavClick={handleNavClick}
          />
        ))}

        <MobilePublishEntry />

        {navItems.slice(2).map((item) => (
          <NavLink
            key={item.href}
            item={item}
            pathname={pathname}
            activeTab={mainTab?.activeTab ?? "shop"}
            onNavClick={handleNavClick}
          />
        ))}
      </div>
    </nav>
  );
}

function NavLink({
  item,
  pathname,
  activeTab,
  onNavClick,
}: {
  item: (typeof navItems)[number];
  pathname: string;
  activeTab: MainTab;
  onNavClick: (
    event: MouseEvent<HTMLAnchorElement>,
    tabId: MainTab,
    isActive: boolean,
  ) => void;
}) {
  const isActive =
    pathname === "/" ? activeTab === item.id : pathname.startsWith(item.href);
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      prefetch
      replace
      aria-current={isActive ? "page" : undefined}
      onClick={(event) => onNavClick(event, item.id, isActive)}
      className={cn(
        "flex min-w-14 flex-col items-center justify-center gap-1 rounded-md px-3 py-1.5 text-xs transition-colors active:opacity-75 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isActive ? "font-medium text-primary" : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-full px-3 py-0.5 transition-colors motion-reduce:transition-none",
          isActive && "bg-primary/10",
        )}
      >
        <Icon className="size-6" />
      </span>
      <span>{item.label}</span>
    </Link>
  );
}
