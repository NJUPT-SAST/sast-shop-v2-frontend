// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopWorkspace } from "../components/shop-workspace";

vi.mock("@/components/cached-spot-marketplace", () => ({
  CachedSpotMarketplace: ({ query = "" }: { query?: string }) => (
    <div data-testid="market-feed" data-query={query}>
      集市商品流
    </div>
  ),
}));

vi.mock("@/components/brand-illustration", () => ({
  BrandIllustration: ({ name }: { name: string }) => (
    <span data-illustration={name} />
  ),
}));

vi.mock("@workspace/ui/components/responsive-dialog", () => {
  const Pass = ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    ResponsiveDialog: ({
      open,
      children,
    }: {
      open: boolean;
      children: React.ReactNode;
    }) => (open ? <div role="dialog">{children}</div> : null),
    ResponsiveDialogContent: Pass,
    ResponsiveDialogDescription: Pass,
    ResponsiveDialogFooter: Pass,
    ResponsiveDialogHeader: Pass,
    ResponsiveDialogTitle: Pass,
  };
});

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage?.clear?.();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function clickButton(label: string) {
  const target = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  expect(target, `Missing button: ${label}`).toBeDefined();
  await act(async () => {
    target!.click();
  });
}

describe("ShopWorkspace channels", () => {
  it("switches across channels with directional slide animation and confirms opening discussion group URL", async () => {
    const groupUrl =
      "https://applink.feishu.cn/client/chat/chatter/add_by_link?link_token=test-token";
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const animateSpy = vi.fn(() => ({ cancel: vi.fn() }));
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      writable: true,
      value: animateSpy,
    });

    await act(async () => {
      root.render(
        <ShopWorkspace
          dataSource="local"
          connectBaseUrl="http://127.0.0.1:1323"
          discussionGroupUrl={groupUrl}
          refreshKey="r1"
        />,
      );
    });

    expect(
      container.querySelector('[data-testid="market-feed"]'),
    ).not.toBeNull();

    await clickButton("官方");
    expect(container.textContent).toContain("功能开发中，敬请期待");
    expect(animateSpy).toHaveBeenLastCalledWith(
      [
        { transform: "translateX(28px)", opacity: 0.45 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      expect.objectContaining({ duration: 240 }),
    );

    await clickButton("加入我们");
    expect(container.textContent).toContain("加入 Shop 需求讨论群");

    await clickButton("确认加入");
    expect(openSpy).toHaveBeenCalledWith(
      groupUrl,
      "_blank",
      "noopener,noreferrer",
    );

    await clickButton("集市");
    expect(
      container.querySelector('[data-testid="market-feed"]'),
    ).not.toBeNull();
    expect(animateSpy).toHaveBeenLastCalledWith(
      [
        { transform: "translateX(-28px)", opacity: 0.45 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      expect.objectContaining({ duration: 240 }),
    );
  });

  it("hides the join button when no discussion group URL is configured", async () => {
    await act(async () => {
      root.render(
        <ShopWorkspace
          dataSource="local"
          connectBaseUrl="http://127.0.0.1:1323"
          discussionGroupUrl={null}
          refreshKey="r2"
        />,
      );
    });

    await clickButton("Token");
    expect(container.textContent).toContain("功能开发中，敬请期待");
    expect(container.textContent).not.toContain("加入我们");
  });

  it("switches channels via horizontal swipe on empty space and respects boundaries and vertical scroll", async () => {
    await act(async () => {
      root.render(
        <ShopWorkspace
          dataSource="local"
          connectBaseUrl="http://127.0.0.1:1323"
          discussionGroupUrl={null}
          refreshKey="r3"
        />,
      );
    });

    const workspace = container.firstElementChild as HTMLDivElement;
    const swipe = async (
      target: Element,
      start: { x: number; y: number },
      end: { x: number; y: number },
    ) => {
      await act(async () => {
        target.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            touches: [{ clientX: start.x, clientY: start.y } as Touch],
          }),
        );
        target.dispatchEvent(
          new TouchEvent("touchend", {
            bubbles: true,
            changedTouches: [{ clientX: end.x, clientY: end.y } as Touch],
          }),
        );
      });
    };

    const selectedTabLabel = () =>
      container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent?.trim();

    expect(selectedTabLabel()).toBe("集市");

    // Swiping right at the first channel stays on 集市
    await swipe(workspace, { x: 80, y: 300 }, { x: 200, y: 304 });
    expect(selectedTabLabel()).toBe("集市");

    // Vertical scroll does not switch channels
    await swipe(workspace, { x: 200, y: 120 }, { x: 140, y: 280 });
    expect(selectedTabLabel()).toBe("集市");

    // Swipe left advances through 官方 -> 闲置 -> Token
    await swipe(workspace, { x: 240, y: 300 }, { x: 120, y: 305 });
    expect(selectedTabLabel()).toBe("官方");

    await swipe(workspace, { x: 240, y: 300 }, { x: 120, y: 305 });
    expect(selectedTabLabel()).toBe("闲置");

    await swipe(workspace, { x: 240, y: 300 }, { x: 120, y: 305 });
    expect(selectedTabLabel()).toBe("Token");

    // Swiping left at the last channel stays on Token
    await swipe(workspace, { x: 240, y: 300 }, { x: 120, y: 305 });
    expect(selectedTabLabel()).toBe("Token");

    // Swipe right goes back to 闲置
    await swipe(workspace, { x: 120, y: 300 }, { x: 240, y: 305 });
    expect(selectedTabLabel()).toBe("闲置");
  });

  it("expands and focuses ExpandableSearch on market channel and hides it on non-market channels", async () => {
    await act(async () => {
      root.render(
        <ShopWorkspace
          dataSource="local"
          connectBaseUrl="http://127.0.0.1:1323"
          discussionGroupUrl={null}
          refreshKey="r4"
        />,
      );
    });

    const searchRoot = () =>
      container.querySelector('[data-slot="expandable-search"]');
    const backdrop = () =>
      document.querySelector<HTMLElement>(
        '[data-slot="expandable-search-backdrop"]',
      );
    const header = () => container.querySelector("header");
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="搜索现货商品"]',
    )!;
    expect(trigger).not.toBeNull();
    expect(searchRoot()?.getAttribute("data-state")).toBe("closed");
    expect(header()?.className).toContain("z-20");
    expect(
      Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent?.trim() === "取消",
      ),
    ).toBeUndefined();

    // Tapping trigger opens search, elevates header z-40 above z-30 scrim, and focuses input
    await act(async () => trigger.click());
    expect(searchRoot()?.getAttribute("data-state")).toBe("open");
    expect(header()?.className).toContain("z-40");
    expect(backdrop()).not.toBeNull();

    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="搜索现货商品"]',
    )!;
    expect(document.activeElement).toBe(input);

    // Tapping backdrop scrim closes search cleanly
    await act(async () => backdrop()!.click());
    expect(searchRoot()?.getAttribute("data-state")).toBe("closed");
    expect(backdrop()).toBeNull();
    expect(header()?.className).toContain("z-20");

    // Typing non-empty query hides backdrop scrim and keeps results on blur
    await act(async () => trigger.click());
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "可乐");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(backdrop()).toBeNull();
    expect(
      container
        .querySelector('[data-testid="market-feed"]')
        ?.getAttribute("data-query"),
    ).toBe("可乐");

    await act(async () => {
      input.blur();
    });
    expect(searchRoot()?.getAttribute("data-state")).toBe("open");
    expect(
      container
        .querySelector('[data-testid="market-feed"]')
        ?.getAttribute("data-query"),
    ).toBe("可乐");

    // Enter saves search term to localStorage
    await act(async () => {
      input.focus();
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(
      JSON.parse(
        window.localStorage.getItem("sast-shop:search-history:shop") ?? "[]",
      ),
    ).toEqual(["可乐"]);

    // Inline clear keeps search open & focused and reveals history panel
    const clearButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="清空搜索"]',
    )!;
    expect(clearButton).not.toBeNull();
    await act(async () => clearButton.click());
    expect(searchRoot()?.getAttribute("data-state")).toBe("open");
    expect(document.activeElement).toBe(input);
    expect(
      container
        .querySelector('[data-testid="market-feed"]')
        ?.getAttribute("data-query"),
    ).toBe("");
    const historyPanel = () =>
      container.querySelector('[data-slot="expandable-search-history"]');
    expect(historyPanel()?.textContent).toContain("最近搜索");
    expect(historyPanel()?.textContent).toContain("可乐");

    // Clicking history chip fills query & hides history panel
    const colaChip = Array.from(
      historyPanel()!.querySelectorAll("button"),
    ).find((btn) => btn.textContent === "可乐")!;
    await act(async () => colaChip.click());
    expect(
      container
        .querySelector('[data-testid="market-feed"]')
        ?.getAttribute("data-query"),
    ).toBe("可乐");
    expect(historyPanel()).toBeNull();

    // Leading exit button clears query and collapses
    const exitButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="退出搜索"]',
    )!;
    await act(async () => exitButton.click());
    expect(searchRoot()?.getAttribute("data-state")).toBe("closed");
    expect(
      container
        .querySelector('[data-testid="market-feed"]')
        ?.getAttribute("data-query"),
    ).toBe("");

    // Reopen and manage history: delete item updates localStorage
    await act(async () => trigger.click());
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[aria-label="管理搜索历史"]')!
        .click(),
    );
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="删除搜索历史 可乐"]',
        )!
        .click(),
    );
    expect(
      window.localStorage.getItem("sast-shop:search-history:shop"),
    ).toBeNull();
    expect(historyPanel()).toBeNull();

    await act(async () => backdrop()!.click());
    expect(searchRoot()?.getAttribute("data-state")).toBe("closed");

    await clickButton("官方");
    expect(searchRoot()).toBeNull();

    await clickButton("集市");
    expect(searchRoot()).not.toBeNull();
    expect(searchRoot()?.getAttribute("data-state")).toBe("closed");
  });
});
