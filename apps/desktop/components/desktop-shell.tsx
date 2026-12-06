"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SastShopMark } from "@workspace/ui/components/sast-shop-mark";
import { DesktopNav } from "./desktop-nav";
import { routeToMainTab, useMainTab } from "./main-tab-context";

export function DesktopShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mainTab = useMainTab();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const activeTab = mainTab?.activeTab ?? "shop";
  const isStoreProductRoute = /^\/group\/shop\/[^/]+\/?$/.test(pathname);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [pathname, activeTab]);

  return (
    <div className="h-dvh overflow-hidden bg-background text-foreground">
      <a
        href="#desktop-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        跳到主要内容
      </a>
      <div
        className={
          isStoreProductRoute
            ? "grid h-full grid-cols-1"
            : "grid h-full grid-cols-[4.5rem_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)]"
        }
      >
        {!isStoreProductRoute ? (
          <aside className="flex min-h-0 flex-col border-r border-border/70 bg-card">
            <div className="flex min-h-16 shrink-0 items-center justify-center border-b border-border/70 lg:justify-start lg:px-5">
              <Link
                href="/"
                aria-label="SAST 商城"
                onClick={(event) => {
                  if (!mainTab) return;
                  event.preventDefault();
                  mainTab.setActiveTab("shop");
                  if (pathname === "/") return;
                  if (routeToMainTab(pathname) !== null) {
                    router.replace("/");
                    return;
                  }
                  router.push("/");
                }}
                className="-mx-2 flex min-h-11 min-w-0 items-center gap-2.5 rounded-md px-2 text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <SastShopMark className="size-7 text-primary" />
                <span className="hidden truncate text-base font-semibold leading-6 lg:inline">
                  SAST 商城
                </span>
              </Link>
            </div>

            <DesktopNav />
          </aside>
        ) : null}

        <div
          ref={scrollContainerRef}
          className="min-h-0 min-w-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
        >
          <main
            id="desktop-main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-7xl px-5 pt-6 pb-10 outline-none xl:px-8"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
