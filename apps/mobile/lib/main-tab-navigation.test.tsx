// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MainTabProvider, useMainTab } from "../components/main-tab-context";
import { MobileBottomNav } from "../components/mobile-bottom-nav";
import { MobileNavigationProvider } from "../components/mobile-navigation-feedback";
import { MobileScrollProvider } from "../components/mobile-scroll-context";

const navigation = vi.hoisted(() => ({
  pathname: "/",
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => navigation.router,
}));

vi.mock("../components/mobile-publish-entry", () => ({
  MobilePublishEntry: () => <button type="button">发布</button>,
}));

function ActiveTabReadout() {
  const mainTab = useMainTab();
  return (
    <output data-testid="active-tab">{mainTab?.activeTab ?? "none"}</output>
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  navigation.pathname = "/";
  navigation.router.push.mockReset();
  navigation.router.replace.mockReset();
  navigation.router.refresh.mockReset();
  window.history.replaceState(null, "", "/");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function renderNav() {
  await act(async () =>
    root.render(
      <MobileNavigationProvider>
        <MobileScrollProvider>
          <MainTabProvider>
            <ActiveTabReadout />
            <MobileBottomNav />
          </MainTabProvider>
        </MobileScrollProvider>
      </MobileNavigationProvider>,
    ),
  );
}

describe("mobile main tab navigation on /", () => {
  it("switches between the four main tabs without changing the URL", async () => {
    await renderNav();
    expect(container.querySelector("output")?.textContent).toBe("shop");

    for (const [label, expectedTab] of [
      ["团购", "group"],
      ["订单", "orders"],
      ["我的", "profile"],
      ["商城", "shop"],
    ] as const) {
      const link = Array.from(
        container.querySelectorAll<HTMLAnchorElement>("a"),
      ).find((anchor) => anchor.textContent?.includes(label));
      expect(link).toBeDefined();
      await act(async () => link!.click());
      expect(container.querySelector("output")?.textContent).toBe(expectedTab);
      expect(link!.getAttribute("aria-current")).toBe("page");
    }

    expect(window.location.pathname).toBe("/");
    expect(navigation.router.push).not.toHaveBeenCalled();
    expect(navigation.router.replace).not.toHaveBeenCalled();
  });

  it("normalizes legacy tab routes back to / when switching tabs", async () => {
    navigation.pathname = "/orders";
    window.history.replaceState(null, "", "/orders");
    await renderNav();

    const groupLink = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a"),
    ).find((anchor) => anchor.textContent?.includes("团购"));
    await act(async () => groupLink!.click());

    expect(container.querySelector("output")?.textContent).toBe("group");
    expect(navigation.router.replace).toHaveBeenCalledExactlyOnceWith("/");
    expect(navigation.router.push).not.toHaveBeenCalled();
  });
});
