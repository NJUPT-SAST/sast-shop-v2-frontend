// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopWorkspace } from "../components/shop-workspace";

vi.mock("@/components/cached-spot-marketplace", () => ({
  CachedSpotMarketplace: () => <div data-testid="market-feed">集市商品流</div>,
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
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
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
});
