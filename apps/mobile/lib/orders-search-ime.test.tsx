// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrdersView } from "../components/orders-view";

vi.mock("next/navigation", () => ({
  usePathname: () => "/orders",
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("../components/managed-image", () => ({
  ManagedImage: () => null,
}));
vi.mock("../components/brand-illustration", () => ({
  BrandIllustration: () => null,
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const emptyPage = {
  items: [],
  currentPage: 1,
  pageSize: 20,
  totalCount: 0,
  hasMore: false,
};

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/orders");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage?.clear?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function renderOrders() {
  await act(async () =>
    root.render(
      <OrdersView
        dataSource="mock"
        connectBaseUrl="http://127.0.0.1:6660"
        refreshKey="1"
        initialFilters={{ type: "spot", view: "buyer", status: "all", query: "" }}
        spotBuyerPage={emptyPage}
        spotSellerPage={emptyPage}
        buyerErrandPage={emptyPage}
        errandTaskPage={emptyPage}
        errors={{
          spotBuyer: false,
          spotSeller: false,
          errandParticipant: false,
          errandCaptain: false,
        }}
      />,
    ),
  );
}

describe("mobile OrdersView search IME safety", () => {
  it("ignores IME Enter keydown events and flushes on committed Enter", async () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    await renderOrders();
    replaceState.mockClear();

    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="搜索店铺或商品"]',
    )!;
    const searchRoot = container.querySelector(
      '[data-slot="expandable-search"]',
    )!;
    expect(trigger).not.toBeNull();
    expect(searchRoot.getAttribute("data-state")).toBe("closed");
    expect(
      Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent?.trim() === "取消",
      ),
    ).toBeUndefined();

    await act(async () => trigger.click());

    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="搜索店铺或商品"]',
    )!;
    expect(searchRoot.getAttribute("data-state")).toBe("open");
    expect(document.activeElement).toBe(input);
    expect(input.type).toBe("search");
    expect(
      document.querySelector('[data-slot="expandable-search-backdrop"]'),
    ).not.toBeNull();

    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "贴纸");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(
      document.querySelector('[data-slot="expandable-search-backdrop"]'),
    ).toBeNull();

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          isComposing: true,
          bubbles: true,
        }),
      );
      const safariEvent = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
      });
      Object.defineProperty(safariEvent, "keyCode", { value: 229 });
      input.dispatchEvent(safariEvent);
    });
    expect(replaceState).not.toHaveBeenCalled();

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(window.location.search).toContain(`q=${encodeURIComponent("贴纸")}`);
    expect(
      JSON.parse(
        window.localStorage.getItem("sast-shop:search-history:orders") ?? "[]",
      ),
    ).toEqual(["贴纸"]);

    await act(async () => {
      input.blur();
    });
    expect(input.value).toBe("贴纸");
    expect(searchRoot.getAttribute("data-state")).toBe("open");

    const clearButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="清空搜索"]',
    )!;
    expect(clearButton).not.toBeNull();
    await act(async () => clearButton.click());
    expect(input.value).toBe("");
    expect(searchRoot.getAttribute("data-state")).toBe("open");
    expect(document.activeElement).toBe(input);
    expect(
      document.querySelector('[data-slot="expandable-search-backdrop"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-slot="expandable-search-history"]')
        ?.textContent,
    ).toContain("贴纸");

    const exitButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="退出搜索"]',
    )!;
    expect(exitButton).not.toBeNull();
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "可乐");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => exitButton.click());
    expect(input.value).toBe("");
    expect(searchRoot.getAttribute("data-state")).toBe("closed");

    await act(async () => trigger.click());
    expect(searchRoot.getAttribute("data-state")).toBe("open");
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(input.value).toBe("");
    expect(searchRoot.getAttribute("data-state")).toBe("closed");
    expect(document.activeElement).toBe(trigger);
  });
});
