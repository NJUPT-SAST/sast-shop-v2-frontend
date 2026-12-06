// @vitest-environment jsdom

import React, { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearResourceCache } from "@workspace/ui/lib/resource-cache";
import { CachedOrdersView } from "../components/cached-orders-view";
import type { OrderFilters } from "./order-filters";

const {
  listSpotOrdersPage,
  listBuyerErrandOrdersPage,
  listErrandTasksPage,
  refresh,
  ensureAgreement,
  cancelErrandDemand,
  getBuyerErrandOrderDetail,
} = vi.hoisted(() => ({
  listSpotOrdersPage: vi.fn(),
  listBuyerErrandOrdersPage: vi.fn(),
  listErrandTasksPage: vi.fn(),
  refresh: vi.fn(),
  ensureAgreement: vi.fn(),
  cancelErrandDemand: vi.fn(),
  getBuyerErrandOrderDetail: vi.fn(),
}));
vi.mock("@sast-shop/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sast-shop/api")>()),
  listSpotOrdersPage,
  listBuyerErrandOrdersPage,
  listErrandTasksPage,
  cancelErrandDemand,
  getBuyerErrandOrderDetail,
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
  useTransactionAgreement: () => ({ ensureAgreement }),
}));

vi.mock("@workspace/ui/components/dialog", () => {
  const Container = ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Dialog: ({
      open,
      children,
    }: {
      open: boolean;
      children: React.ReactNode;
    }) => (open ? <div role="dialog">{children}</div> : null),
    DialogContent: Container,
    DialogHeader: Container,
    DialogFooter: Container,
    DialogTitle: Container,
    DialogDescription: Container,
  };
});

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
  now = 1_800_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  listSpotOrdersPage.mockReset().mockResolvedValue(page());
  listBuyerErrandOrdersPage.mockReset().mockResolvedValue(page());
  listErrandTasksPage.mockReset().mockResolvedValue(page([task]));
  refresh.mockReset();
  ensureAgreement.mockReset().mockResolvedValue(true);
  cancelErrandDemand.mockReset();
  getBuyerErrandOrderDetail.mockReset();
  firstCommits = [];
  window.history.replaceState(null, "", "/orders?type=errand&view=captain");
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
    expect(container.textContent).toContain("没有符合条件的订单");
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
    expect(container.textContent).not.toContain("没有符合条件的订单");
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
    expect(container.textContent).toContain("没有符合条件的订单");
  });
  it("keeps the existing filter input mounted when a manual refresh receives updated URL filters", async () => {
    await render("visit-1");
    const input = container.querySelector<HTMLInputElement>(
      `input[aria-label="搜索订单"]`,
    )!;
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
    expect(container.querySelector(`input[aria-label="搜索订单"]`)).toBe(input);
    expect(input.value).toBe("缓存");
    expect(container.textContent).toContain(task.storeName);
  });

  it("retains an uncertain withdrawal lock when refresh receives the locally selected URL filter", async () => {
    const participantFilters: OrderFilters = {
      type: "errand",
      view: "participant",
      status: "all",
      query: "",
    };
    const demand = {
      id: "8001",
      storeId: "3001",
      createdAt: "2026-10-05T08:00:00Z",
      store: { id: "3001", name: "缓存拼单", address: "", logoUrl: "" },
      status: "open",
      productTemplates: [],
      totalOriginAmountCents: 200,
      totalActualAmountCents: null,
      totalServiceFeeCents: 0,
      productTotalCount: 0,
    };
    listBuyerErrandOrdersPage.mockResolvedValue(page([demand]));
    getBuyerErrandOrderDetail
      .mockResolvedValueOnce({ ...demand, updatedAt: "2026-10-05T08:00:00Z" })
      .mockRejectedValueOnce(new Error("读取失败"));
    cancelErrandDemand.mockRejectedValue(new Error("响应丢失"));
    window.history.replaceState(
      null,
      "",
      "/orders?type=errand&view=participant",
    );
    await render("visit-1", participantFilters);
    async function click(label: string) {
      const button = Array.from(container.querySelectorAll("button")).find(
        (item) => item.textContent?.trim() === label,
      );
      expect(button).toBeDefined();
      await act(async () => button!.click());
    }
    await click("未接单");
    expect(window.location.search).toContain("status=open");
    await click("撤回");
    await click("撤回需求");
    expect(container.textContent).toContain("撤回结果待核实");
    expect(cancelErrandDemand).toHaveBeenCalledTimes(1);
    await render("manual-refresh", { ...participantFilters, status: "open" });
    expect(container.textContent).toContain("撤回结果待核实");
    expect(
      Array.from(container.querySelectorAll("button")).some(
        (item) => item.textContent?.trim() === "撤回",
      ),
    ).toBe(false);
    expect(container.querySelector('a[href*="editDemandId"]')).toBeNull();
    expect(cancelErrandDemand).toHaveBeenCalledTimes(1);
  });

  it("switches order types with DisplayTabBar click and keyboard navigation", async () => {
    const spotBuyerOrder = {
      id: "9001",
      orderNo: "SPOT-9001",
      store: { id: "3001", name: "小卖部", address: "", logoUrl: "" },
      productTitle: "测试现货商品",
      productDescription: "",
      productImageUrl: "",
      quantity: 1,
      unitPriceCents: 300,
      totalAmountCents: 300,
      billId: "9101",
      seller: null,
      status: "pending_payment",
      createdAt: "2026-10-05T08:00:00Z",
      paidAt: null,
      completedAt: null,
      cancelledAt: null,
      bill: null,
    };
    listSpotOrdersPage.mockImplementation(async ({ perspective }) =>
      perspective === "purchaser" ? page([spotBuyerOrder]) : page(),
    );
    window.history.replaceState(null, "", "/orders?type=spot&view=buyer");
    await render("visit-1", buyerFilters);

    const tablist = container.querySelector('[role="tablist"][aria-label="订单类型"]');
    expect(tablist).not.toBeNull();
    const getTab = (label: string) =>
      Array.from(
        tablist!.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
      ).find((tab) => tab.textContent?.trim() === label)!;

    const spotTab = getTab("现货");
    const errandTab = getTab("跑腿");
    expect(spotTab.getAttribute("aria-selected")).toBe("true");
    expect(spotTab.tabIndex).toBe(0);
    expect(errandTab.getAttribute("aria-selected")).toBe("false");
    expect(errandTab.tabIndex).toBe(-1);
    expect(container.textContent).toContain("测试现货商品");
    expect(container.textContent).toContain("共 1 笔");

    await act(async () => errandTab.click());
    expect(errandTab.getAttribute("aria-selected")).toBe("true");
    expect(spotTab.getAttribute("aria-selected")).toBe("false");
    expect(window.location.search).toContain("type=errand");
    expect(container.textContent).toContain("我的拼单");
    expect(container.textContent).toContain("团长任务");

    await act(async () => spotTab.click());
    expect(spotTab.getAttribute("aria-selected")).toBe("true");
    expect(window.location.search).not.toContain("type=errand");
    expect(container.textContent).toContain("我购买的");
    expect(container.textContent).toContain("我售出的");

    await act(async () => {
      spotTab.focus();
      spotTab.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });
    expect(errandTab.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(errandTab);
    expect(window.location.search).toContain("type=errand");

    await act(async () => {
      errandTab.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
      );
    });
    expect(spotTab.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(spotTab);
    expect(window.location.search).not.toContain("type=errand");
  });

  it("switches perspectives with SegmentedControl for spot and errand orders", async () => {
    const spotBuyerOrder = {
      id: "9001",
      orderNo: "SPOT-9001",
      store: { id: "3001", name: "小卖部", address: "", logoUrl: "" },
      productTitle: "买家现货商品",
      productDescription: "",
      productImageUrl: "",
      quantity: 1,
      unitPriceCents: 300,
      totalAmountCents: 300,
      billId: "9101",
      seller: null,
      status: "pending_payment",
      createdAt: "2026-10-05T08:00:00Z",
      paidAt: null,
      completedAt: null,
      cancelledAt: null,
      bill: null,
    };
    const spotSellerOrder = {
      ...spotBuyerOrder,
      id: "9002",
      orderNo: "SPOT-9002",
      productTitle: "卖家现货商品",
    };
    const participantDemand = {
      id: "8002",
      storeId: "3001",
      createdAt: "2026-10-05T08:00:00Z",
      store: { id: "3001", name: "拼单店铺", address: "", logoUrl: "" },
      status: "open",
      productTemplates: [],
      totalOriginAmountCents: 500,
      totalActualAmountCents: null,
      totalServiceFeeCents: 50,
      productTotalCount: 1,
    };
    listSpotOrdersPage.mockImplementation(async ({ perspective }) =>
      perspective === "seller" ? page([spotSellerOrder]) : page([spotBuyerOrder]),
    );
    listBuyerErrandOrdersPage.mockResolvedValue(page([participantDemand]));

    window.history.replaceState(null, "", "/orders?type=spot&view=buyer");
    await render("visit-1", buyerFilters);

    const getRadio = (label: string) => {
      const group = container.querySelector(
        '[role="radiogroup"][aria-label="订单查看身份"]',
      );
      expect(group).not.toBeNull();
      return Array.from(
        group!.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
      ).find((radio) => radio.textContent?.trim() === label)!;
    };

    expect(getRadio("我购买的").getAttribute("aria-checked")).toBe("true");
    expect(container.textContent).toContain("买家现货商品");

    await act(async () => getRadio("我售出的").click());
    expect(getRadio("我售出的").getAttribute("aria-checked")).toBe("true");
    expect(getRadio("我购买的").getAttribute("aria-checked")).toBe("false");
    expect(window.location.search).toContain("view=seller");
    expect(container.textContent).toContain("卖家现货商品");
    expect(container.textContent).not.toContain("买家现货商品");

    await act(async () => getRadio("我购买的").click());
    expect(getRadio("我购买的").getAttribute("aria-checked")).toBe("true");
    expect(container.textContent).toContain("买家现货商品");

    const errandTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.trim() === "跑腿")!;
    await act(async () => errandTab.click());

    expect(getRadio("我的拼单").getAttribute("aria-checked")).toBe("true");
    expect(container.textContent).toContain("拼单店铺");

    await act(async () => getRadio("团长任务").click());
    expect(getRadio("团长任务").getAttribute("aria-checked")).toBe("true");
    expect(getRadio("我的拼单").getAttribute("aria-checked")).toBe("false");
    expect(window.location.search).toContain("view=captain");
    expect(container.textContent).toContain(task.storeName);
    expect(container.textContent).not.toContain("拼单店铺");

    await act(async () => getRadio("我的拼单").click());
    expect(getRadio("我的拼单").getAttribute("aria-checked")).toBe("true");
    expect(container.textContent).toContain("拼单店铺");
  });
});
