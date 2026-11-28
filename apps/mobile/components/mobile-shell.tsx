"use client";

import { Activity, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useMobileKeyboard } from "@/hooks/use-mobile-keyboard";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { useMainTab } from "./main-tab-context";
import { MobileHeader } from "./mobile-header";
import { MobileHeaderActionsProvider } from "./mobile-header-actions";
import { MobilePageTransition } from "./mobile-page-transition";
import {
  MobileNavigationProvider,
  useMobileNavigation,
  useMobilePathname,
} from "./mobile-navigation-feedback";
import {
  hasMobileNavigationSkeleton,
  MobileNavigationSkeleton,
} from "./mobile-navigation-skeleton";
import { MobileScrollProvider } from "./mobile-scroll-context";
import { MobileScrollArea } from "./mobile-scroll-area";

const mainRoutes = ["/", "/shop", "/group", "/orders", "/profile"] as const;

export function MobileShell({ children }: { children: ReactNode }) {
  return (
    <MobileNavigationProvider shouldShowSkeleton={hasMobileNavigationSkeleton}>
      <MobileShellContent>{children}</MobileShellContent>
    </MobileNavigationProvider>
  );
}

function MobileShellContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const displayPath = useMobilePathname();
  const pendingPath = useMobileNavigation()?.pendingPath;
  const mainTab = useMainTab();
  const isMainRoute = mainRoutes.some((route) => route === displayPath);
  const isKeyboardOpen = useMobileKeyboard();
  const scrollAreaKey =
    pathname === "/" && mainTab ? `/${mainTab.activeTab}` : pathname;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background pt-[var(--mobile-safe-top)] text-foreground">
      <MobileScrollProvider>
        <MobileHeaderActionsProvider>
          <MobileHeader />

          <MobilePageTransition>
            <MobileScrollArea
              key={scrollAreaKey}
              hasBottomNav={isMainRoute && !isKeyboardOpen}
              pendingPath={pendingPath}
            >
              <Activity mode={pendingPath ? "hidden" : "visible"}>
                {children}
              </Activity>
              {pendingPath ? (
                <MobileNavigationSkeleton pathname={pendingPath} />
              ) : null}
            </MobileScrollArea>
          </MobilePageTransition>

          {isMainRoute ? <MobileBottomNav hidden={isKeyboardOpen} /> : null}
        </MobileHeaderActionsProvider>
      </MobileScrollProvider>
    </div>
  );
}
