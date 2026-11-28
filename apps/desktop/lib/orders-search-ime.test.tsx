// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrdersView } from "../components/orders-view";

vi.mock("next/navigation", () => ({
  usePathname: () => "/orders",
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("../components/transaction-agreement-provider", () => ({
  useTransactionAgreement: () => ({ ensureAgreement: vi.fn() }),
}));
vi.mock("../components/managed-image", () => ({
  ManagedImage: () => null,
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
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/orders");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function renderOrders() {
  await act(async () =>
    root.render(
      <OrdersView
        dataSource="mock"
        connectBaseUrl="http://127.0.0.1:6660"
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

describe("desktop OrdersView search IME safety", () => {
  it("does not flush the search route on Enter while composing or keyCode 229, and flushes on normal Enter", async () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    await renderOrders();
    replaceState.mockClear();

    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="搜索订单"]',
    )!;
    expect(input.type).toBe("search");

    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "矿泉水");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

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
    expect(window.location.search).toContain(
      `q=${encodeURIComponent("矿泉水")}`,
    );
  });
});
