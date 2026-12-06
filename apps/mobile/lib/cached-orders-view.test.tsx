// @vitest-environment jsdom

import React, { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearResourceCache } from "@workspace/ui/lib/resource-cache";
import { CachedOrdersView } from "../components/cached-orders-view";
import type { OrderFilters } from "./order-filters";
import type { WestPocket } from "@sast-shop/api";

const {
  listSpotOrdersPage,
  listBuyerErrandOrdersPage,
  listErrandTasksPage,
  listMyPockets,
  refresh,
} = vi.hoisted(() => ({
  listSpotOrdersPage: vi.fn(),
  listBuyerErrandOrdersPage: vi.fn(),
  listErrandTasksPage: vi.fn(),
  listMyPockets: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@sast-shop/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sast-shop/api")>()),
  listSpotOrdersPage,
  listBuyerErrandOrdersPage,
  listErrandTasksPage,
  listMyPockets,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/orders",
  useRouter: () => ({ refresh }),
}));
vi.mock("../components/managed-image", () => ({ ManagedImage: () => null }));
vi.mock("../components/brand-illustration", () => ({
  BrandIllustration: () => null,
}));
vi.mock("../components/transaction-agreement-provider", () => ({
  useTransactionAgreement: () => ({ ensureAgreement: vi.fn() }),
}));

const captainFilters: OrderFilters = {
  type: "errand",
  view: "captain",
  status: "all",
  query: "",
};
const buyerFilters: OrderFilters = {
  type: "spot",
  view: "buyer",
  status: "all",
  query: "",
};
const task = {
  id: "7001",
  storeId: "3001",
  storeName: "缓存采购任务",
  status: "shopping",
  itemCount: 1,
  items: [],
  updatedAt: "2026-10-05T08:00:00Z",
  createdAt: "2026-10-05T08:00:00Z",
};
function page(items: unknown[] = []) {
  return {
    items,
    currentPage: 1,
    pageSize: 20,
    totalCount: items.length,
    hasMore: false,
  };
}
let root: Root;
let container: HTMLDivElement;
let now: number;
let firstCommits: string[];
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn(() => 1),
  );
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  clearResourceCache();
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  now = 1_800_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  listSpotOrdersPage.mockReset().mockResolvedValue(page());
  listBuyerErrandOrdersPage.mockReset().mockResolvedValue(page());
  listErrandTasksPage.mockReset().mockResolvedValue(page([task]));
  listMyPockets.mockReset().mockResolvedValue({
    pockets: [
      {
        id: "9001",
        title: "晚餐分摊",
        status: "collecting",
        participantCount: 3,
        totalCents: 9000,
        ownerId: "42",
        owner: { id: "42", name: "张同学", avatarUrl: "" },
        revision: "1",
        ownerShareCents: 3000,
        receivableCents: 6000,
        isOwner: true,
        createdAt: null,
        updatedAt: null,
        publishedAt: null,
        cancelReason: "",
      } satisfies WestPocket,
    ],
    nextPageToken: "",
  });
  refresh.mockReset();
  firstCommits = [];
  window.history.replaceState(null, "", "/orders?type=errand&view=captain");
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
function Probe({
  refreshKey,
  filters,
}: {
  refreshKey: string;
  filters: OrderFilters;
}) {
  useLayoutEffect(() => {
    firstCommits.push(container.textContent ?? "");
  }, []);
  return (
    <CachedOrdersView
      dataSource="mock"
      connectBaseUrl="http://localhost/api/connect"
      initialFilters={filters}
      initialPocketTab={
        new URLSearchParams(window.location.search).get("tab") === "pocket"
      }
      initialPocketPerspective={
        new URLSearchParams(window.location.search).get("pocketView") ===
        "member"
          ? "member"
          : "owner"
      }
      refreshKey={refreshKey}
    />
  );
}
async function render(refreshKey: string, filters = captainFilters) {
  await act(async () =>
    root.render(<Probe refreshKey={refreshKey} filters={filters} />),
  );
}
async function leave() {
  await act(async () => root.render(null));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("cached orders list", () => {
  it("selects Pocket perspective via SegmentedControl inside DisplayTabPanel and restores it from the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/orders?tab=pocket&pocketView=member",
    );
    await render("visit-pocket", buyerFilters);
    expect(listMyPockets).toHaveBeenLastCalledWith(
      { perspective: "member" },
      { dataSource: "mock", connectBaseUrl: "http://localhost/api/connect" },
    );
    const panel = container.querySelector<HTMLElement>(
      '[data-slot="display-tab-panel"]',
    )!;
    const perspective = container.querySelector<HTMLElement>(
      '[role="radiogroup"][aria-label="Pocket视角"]',
    )!;
    expect(panel.firstElementChild).toBe(perspective);
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(3);

    const radios = Array.from(
      perspective.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    const ownerRadio = radios.find((item) => item.textContent === "我发起的")!;
    const memberRadio = radios.find((item) => item.textContent === "我参与的")!;
    expect(ownerRadio.getAttribute("aria-checked")).toBe("false");
    expect(memberRadio.getAttribute("aria-checked")).toBe("true");

    await act(async () => ownerRadio.click());
    expect(ownerRadio.getAttribute("aria-checked")).toBe("true");
    expect(memberRadio.getAttribute("aria-checked")).toBe("false");
    expect(listMyPockets).toHaveBeenLastCalledWith(
      { perspective: "owner" },
      { dataSource: "mock", connectBaseUrl: "http://localhost/api/connect" },
    );
    expect(new URLSearchParams(window.location.search).has("pocketView")).toBe(
      false,
    );

    window.history.replaceState(
      null,
      "",
      "/orders?tab=pocket&pocketView=member",
    );
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    expect(memberRadio.getAttribute("aria-checked")).toBe("true");
    expect(ownerRadio.getAttribute("aria-checked")).toBe("false");
    expect(listMyPockets).toHaveBeenCalledTimes(2);
  });

  it("loads a restored Pocket tab while ordinary orders are still loading", async () => {
    const pending = new Promise<ReturnType<typeof page>>(() => undefined);
    listSpotOrdersPage.mockReturnValue(pending);
    listBuyerErrandOrdersPage.mockReturnValue(pending);
    listErrandTasksPage.mockReturnValue(pending);
    window.history.replaceState(null, "", "/orders?tab=pocket");
    await render("visit-pocket", buyerFilters);
    expect(container.textContent).toContain("晚餐分摊");
    expect(container.querySelector('[aria-label="正在加载订单"]')).toBeNull();
    expect(
      container.querySelector('[data-slot="expandable-search"]'),
    ).toBeNull();
    expect(
      container.querySelector('button[aria-label="搜索店铺或商品"]'),
    ).toBeNull();
    expect(
      container.querySelector('input[aria-label="搜索店铺或商品"]'),
    ).toBeNull();
    expect(
      container.querySelector('[role="tab"][data-state="active"]')?.textContent,
    ).toBe("Pocket");
    expect(container.textContent).not.toContain("我的 Pocket");
    expect(container.textContent).not.toContain("发起 Pocket");
    expect(listMyPockets).toHaveBeenCalledWith(
      { perspective: "owner" },
      { dataSource: "mock", connectBaseUrl: "http://localhost/api/connect" },
    );
  });

  it("switches Pocket at the same level without adding history and restores ordinary filters", async () => {
    await render("visit-1");
    const historyLength = window.history.length;
    const selectTab = async (label: string) => {
      const tab = Array.from(
        container.querySelectorAll<HTMLElement>('[role="tab"]'),
      ).find((element) => element.textContent === label);
      expect(tab).toBeDefined();
      await act(async () => tab!.click());
    };
    await selectTab("Pocket");
    expect(new URLSearchParams(window.location.search).get("tab")).toBe(
      "pocket",
    );
    expect(window.history.length).toBe(historyLength);
    expect(container.textContent).toContain("晚餐分摊");
    await selectTab("跑腿");
    expect(new URLSearchParams(window.location.search).has("tab")).toBe(false);
    expect(container.textContent).toContain(task.storeName);
    expect(window.history.length).toBe(historyLength);
    expect(listErrandTasksPage).toHaveBeenCalledOnce();
    window.history.replaceState(null, "", "/orders?tab=pocket");
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    expect(container.textContent).toContain("晚餐分摊");
    expect(listMyPockets).toHaveBeenCalledTimes(1);
    await render("manual-refresh");
    expect(listMyPockets).toHaveBeenCalledTimes(2);
  });

  it("shows cached orders on the first commit after navigating back without another request", async () => {
    await render("visit-1");
    expect(container.textContent).toContain(task.storeName);
    await leave();
    await render("visit-2");
    expect(firstCommits.at(-1)).toContain(task.storeName);
    expect(container.querySelector('[aria-label="正在加载订单"]')).toBeNull();
    expect(listSpotOrdersPage).toHaveBeenCalledTimes(2);
    expect(listErrandTasksPage).toHaveBeenCalledTimes(1);
  });

  it("silently refreshes stale orders while retaining the previous cards", async () => {
    await render("visit-1");
    await leave();
    now += 15_001;
    const latest = deferred<ReturnType<typeof page>>();
    listErrandTasksPage.mockReturnValueOnce(latest.promise);
    await render("visit-2");
    expect(firstCommits.at(-1)).toContain(task.storeName);
    expect(container.textContent).toContain(task.storeName);
    expect(container.querySelector('[aria-label="正在加载订单"]')).toBeNull();
    expect(listErrandTasksPage).toHaveBeenCalledTimes(2);
    await act(async () =>
      latest.resolve(page([{ ...task, storeName: "后台更新的采购任务" }])),
    );
    expect(container.textContent).toContain("后台更新的采购任务");
  });

  it("refreshes same-mounted manual reload and applies URL filters independently of cached lists", async () => {
    await render("visit-1");
    listErrandTasksPage.mockResolvedValueOnce(
      page([{ ...task, storeName: "手动更新的采购任务" }]),
    );
    await render("manual-refresh");
    expect(container.textContent).toContain("手动更新的采购任务");
    expect(listErrandTasksPage).toHaveBeenCalledTimes(2);
    window.history.replaceState(null, "", "/orders?type=spot&view=buyer");
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    await render("manual-refresh", buyerFilters);
    expect(container.textContent).not.toContain("手动更新的采购任务");
    expect(container.textContent).toContain("暂无现货买方订单");
    expect(listErrandTasksPage).toHaveBeenCalledTimes(2);
  });

  it("keeps cached cards after a background failure and retries without replacing the route", async () => {
    await render("visit-1");
    listErrandTasksPage.mockRejectedValueOnce(new Error("离线"));
    await render("manual-refresh");
    expect(container.textContent).toContain(task.storeName);
    expect(container.textContent).toContain("部分订单更新失败");
    const retry = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "重新加载",
    );
    expect(retry).toBeDefined();
    await act(async () => retry!.click());
    expect(container.textContent).not.toContain("部分订单更新失败");
    expect(listErrandTasksPage).toHaveBeenCalledTimes(3);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows a local skeleton for a cold perspective while other lists are ready", async () => {
    const pending = deferred<ReturnType<typeof page>>();
    listErrandTasksPage.mockReturnValueOnce(pending.promise);
    await render("visit-1");
    expect(container.querySelector('[aria-label="正在加载订单"]')).toBeNull();
    expect(
      container.querySelector('[aria-label="正在加载该视角订单"]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("暂无现货买方订单");
    await act(async () => pending.resolve(page([task])));
    expect(container.textContent).toContain(task.storeName);
  });

  it("maps a first failure to only its perspective", async () => {
    listErrandTasksPage.mockRejectedValueOnce(new Error("离线"));
    await render("visit-1");
    expect(container.textContent).toContain("订单加载失败");
    window.history.replaceState(null, "", "/orders?type=spot&view=buyer");
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    await render("visit-1", buyerFilters);
    expect(container.textContent).not.toContain("订单加载失败");
    expect(container.textContent).toContain("暂无现货买方订单");
  });
  it("keeps the existing filter input mounted when a manual refresh receives updated URL filters", async () => {
    await render("visit-1");
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="搜索店铺或商品"]',
    )!;
    await act(async () => trigger.click());
    const input = container.querySelector<HTMLInputElement>(
      `input[aria-label="搜索店铺或商品"]`,
    )!;
    expect(document.activeElement).toBe(input);
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "缓存");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(input.value).toBe("缓存");
    window.history.replaceState(
      null,
      "",
      "/orders?type=errand&view=captain&q=缓存",
    );
    await render("manual-refresh", { ...captainFilters, query: "缓存" });
    expect(container.querySelector(`input[aria-label="搜索店铺或商品"]`)).toBe(
      input,
    );
    expect(input.value).toBe("缓存");
    expect(container.textContent).toContain(task.storeName);
  });

  it("starts ExpandableSearch expanded when URL ?q= is restored, preserves non-empty blur, and exits via leading back button", async () => {
    window.history.replaceState(
      null,
      "",
      `/orders?type=errand&view=captain&q=${encodeURIComponent("缓存")}`,
    );
    await render("visit-query", { ...captainFilters, query: "缓存" });
    const searchRoot = container.querySelector(
      '[data-slot="expandable-search"]',
    )!;
    expect(searchRoot.getAttribute("data-state")).toBe("open");
    expect(
      document.querySelector('[data-slot="expandable-search-backdrop"]'),
    ).toBeNull();
    expect(
      Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent?.trim() === "取消",
      ),
    ).toBeUndefined();
    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="搜索店铺或商品"]',
    )!;
    expect(input.value).toBe("缓存");

    // Blurring while query is non-empty keeps results visible
    await act(async () => {
      input.focus();
      input.blur();
    });
    expect(input.value).toBe("缓存");
    expect(searchRoot.getAttribute("data-state")).toBe("open");

    // Leading exit button clears query and collapses
    const exitButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="退出搜索"]',
    )!;
    expect(exitButton).not.toBeNull();
    await act(async () => exitButton.click());
    expect(input.value).toBe("");
    expect(searchRoot.getAttribute("data-state")).toBe("closed");

    // Empty blur collapses back to closed
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="搜索店铺或商品"]',
    )!;
    await act(async () => trigger.click());
    expect(searchRoot.getAttribute("data-state")).toBe("open");
    await act(async () => {
      input.blur();
    });
    expect(searchRoot.getAttribute("data-state")).toBe("closed");
  });

  it("saves, selects, deletes, and clears orders search history in localStorage", async () => {
    window.history.replaceState(null, "", "/orders?type=errand&view=captain");
    await render("visit-history", captainFilters);

    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="搜索店铺或商品"]',
    )!;
    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="搜索店铺或商品"]',
    )!;
    const searchRoot = container.querySelector(
      '[data-slot="expandable-search"]',
    )!;

    await act(async () => trigger.click());
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "奶茶");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "咖啡");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });

    expect(
      JSON.parse(
        window.localStorage.getItem("sast-shop:search-history:orders") ?? "[]",
      ),
    ).toEqual(["咖啡", "奶茶"]);

    const clearButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="清空搜索"]',
    )!;
    await act(async () => clearButton.click());
    expect(searchRoot.getAttribute("data-state")).toBe("open");
    const historyPanel = () =>
      container.querySelector('[data-slot="expandable-search-history"]');
    expect(historyPanel()?.textContent).toContain("最近搜索");

    const naichaChip = Array.from(
      historyPanel()!.querySelectorAll("button"),
    ).find((btn) => btn.textContent === "奶茶")!;
    await act(async () => naichaChip.click());
    expect(input.value).toBe("奶茶");
    expect(historyPanel()).toBeNull();

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[aria-label="清空搜索"]')!
        .click(),
    );
    expect(historyPanel()).not.toBeNull();

    const manageButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="管理搜索历史"]',
    )!;
    await act(async () => manageButton.click());

    const deleteNaicha = container.querySelector<HTMLButtonElement>(
      'button[aria-label="删除搜索历史 奶茶"]',
    )!;
    expect(deleteNaicha).not.toBeNull();
    await act(async () => deleteNaicha.click());
    expect(
      JSON.parse(
        window.localStorage.getItem("sast-shop:search-history:orders") ?? "[]",
      ),
    ).toEqual(["咖啡"]);

    const clearAllButton = Array.from(
      historyPanel()!.querySelectorAll("button"),
    ).find((btn) => btn.textContent === "全部清空")!;
    await act(async () => clearAllButton.click());
    expect(
      window.localStorage.getItem("sast-shop:search-history:orders"),
    ).toBeNull();
    expect(historyPanel()).toBeNull();
  });

  it("supports keyboard and swipe switching on DisplayTabBar while ignoring [data-no-tab-swipe='true']", async () => {
    window.history.replaceState(null, "", "/orders?type=spot&view=buyer");
    await render("visit-swipe", buyerFilters);

    const activeTabLabel = () =>
      container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent?.trim();

    expect(activeTabLabel()).toBe("现货");

    // Keyboard navigation on DisplayTabBar
    const spotTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((el) => el.textContent === "现货")!;
    await act(async () => {
      spotTab.focus();
      spotTab.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }),
      );
    });
    expect(activeTabLabel()).toBe("跑腿");

    const errandTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((el) => el.textContent === "跑腿")!;
    await act(async () => {
      errandTab.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "End" }),
      );
    });
    expect(activeTabLabel()).toBe("Pocket");

    const pocketTabEl = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((el) => el.textContent === "Pocket")!;
    await act(async () => {
      pocketTabEl.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Home" }),
      );
    });
    expect(activeTabLabel()).toBe("现货");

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

    // Swiping on [data-no-tab-swipe="true"] (SegmentedControl & status filter bar) must NOT switch tabs
    const segmented = container.querySelector('[data-slot="segmented-control"]')!;
    await swipe(segmented, { x: 240, y: 120 }, { x: 100, y: 120 });
    expect(activeTabLabel()).toBe("现货");

    const statusBar = container.querySelector('[data-no-tab-swipe="true"]:not([data-slot="segmented-control"])')!;
    await swipe(statusBar, { x: 240, y: 200 }, { x: 100, y: 200 });
    expect(activeTabLabel()).toBe("现货");

    // Swiping on root container switches tabs: 现货 -> 跑腿 -> Pocket -> 跑腿
    const rootEl = container.firstElementChild!;
    await swipe(rootEl, { x: 240, y: 300 }, { x: 100, y: 304 });
    expect(activeTabLabel()).toBe("跑腿");

    await swipe(rootEl, { x: 240, y: 300 }, { x: 100, y: 304 });
    expect(activeTabLabel()).toBe("Pocket");

    await swipe(rootEl, { x: 100, y: 300 }, { x: 240, y: 304 });
    expect(activeTabLabel()).toBe("跑腿");
  });

  it("switches perspectives via SegmentedControl for spot and errand orders", async () => {
    window.history.replaceState(null, "", "/orders?type=spot&view=buyer");
    await render("visit-perspectives", buyerFilters);

    const getRadios = (label: string) => {
      const group = container.querySelector<HTMLElement>(
        `[role="radiogroup"][aria-label="${label}"]`,
      )!;
      expect(group).not.toBeNull();
      return Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    };

    let radios = getRadios("订单视角");
    expect(radios.map((r) => r.textContent)).toEqual(["我购买的", "我售出的"]);
    expect(radios[0]!.getAttribute("aria-checked")).toBe("true");

    await act(async () => radios[1]!.click());
    expect(radios[1]!.getAttribute("aria-checked")).toBe("true");
    expect(new URLSearchParams(window.location.search).get("view")).toBe("seller");

    // Switch to errand tab and verify SegmentedControl perspective options + keyboard nav
    const errandTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((el) => el.textContent === "跑腿")!;
    await act(async () => errandTab.click());

    radios = getRadios("订单视角");
    expect(radios.map((r) => r.textContent)).toEqual(["我的拼单", "团长任务"]);
    expect(radios[0]!.getAttribute("aria-checked")).toBe("true");

    await act(async () => {
      radios[0]!.focus();
      radios[0]!.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }),
      );
    });
    expect(radios[1]!.getAttribute("aria-checked")).toBe("true");
    expect(new URLSearchParams(window.location.search).get("view")).toBe("captain");
    expect(container.textContent).toContain(task.storeName);
  });
});
