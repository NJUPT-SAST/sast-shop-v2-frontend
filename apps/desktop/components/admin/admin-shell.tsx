"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import {
  RiArrowLeftLine,
  RiLogoutBoxRLine,
  RiShieldCheckLine,
} from "@remixicon/react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { adminSections } from "@/lib/admin-navigation";
import { useAdminSession } from "./admin-session";

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { identity, logout } = useAdminSession();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  return (
    <div className="grid h-dvh grid-cols-[11rem_minmax(0,1fr)] overflow-hidden bg-background lg:grid-cols-[14rem_minmax(0,1fr)]">
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        跳到主要内容
      </a>
      <aside className="flex min-h-0 flex-col border-r bg-card">
        <Link
          href="/admin"
          className="flex min-h-16 items-center gap-2 border-b px-4 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <RiShieldCheckLine
            className="size-5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span className="truncate">SAST 管理后台</span>
        </Link>
        <nav
          aria-label="管理导航"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3"
        >
          {adminSections.map((section) => {
            const selected =
              section.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(section.href);
            return (
              <Button
                key={section.key}
                variant="ghost"
                asChild
                className={
                  selected
                    ? "justify-start bg-primary/10 font-semibold text-primary hover:bg-primary/15 hover:text-primary"
                    : "justify-start text-muted-foreground hover:text-foreground"
                }
              >
                <Link
                  href={section.href}
                  aria-current={selected ? "page" : undefined}
                >
                  <span className="truncate">{section.title}</span>
                </Link>
              </Button>
            );
          })}
        </nav>
        <div className="space-y-2 border-t p-3">
          <div className="space-y-1.5 px-2 pb-1">
            <p className="truncate text-sm font-medium">{identity.name}</p>
            <Badge variant="neutral">
              {identity.role === "superadmin" ? "超级管理员" : "管理员"}
            </Badge>
          </div>
          <Button variant="ghost" asChild className="w-full justify-start">
            <Link href="/shop">
              <RiArrowLeftLine aria-hidden="true" data-icon="inline-start" />
              返回商城
            </Link>
          </Button>
          <div className="border-t pt-2">
            <Button
              variant="ghost"
              className="w-full justify-start text-destructive hover:text-destructive"
              onClick={() => void logout()}
            >
              <RiLogoutBoxRLine aria-hidden="true" data-icon="inline-start" />
              退出登录
            </Button>
          </div>
        </div>
      </aside>
      <main
        ref={mainRef}
        id="admin-main-content"
        tabIndex={-1}
        className="min-w-0 overflow-y-auto overscroll-contain p-5 outline-none [scrollbar-gutter:stable] lg:p-7"
      >
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
