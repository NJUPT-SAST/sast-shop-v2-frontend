// @vitest-environment jsdom

import React, { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  PageResult,
  ProductCategory,
  ProductTemplate,
  Store,
} from "@sast-shop/api";
import { clearResourceCache } from "@workspace/ui/lib/resource-cache";
import { ErrandShop } from "../components/errand-shop";

const { listProductTemplatesPage, refresh, toastError } = vi.hoisted(() => ({
  listProductTemplatesPage: vi.fn(),
  refresh: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@sast-shop/api", () => ({
  listProductTemplatesPage,
  createErrandDemand: vi.fn(),
  updateErrandDemand: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
}));
vi.mock("../components/transaction-agreement-provider", () => ({
  useTransactionAgreement: () => ({ ensureAgreement: vi.fn() }),
}));
vi.mock("../components/store-edit-dialog", () => ({
  StoreEditDialog: () => null,
}));
vi.mock("../components/managed-image", () => ({ ManagedImage: () => null }));
vi.mock("sonner", () => ({
  toast: { error: toastError, success: vi.fn() },
}));
vi.mock("@workspace/ui/components/infinite-list-status", () => ({
  InfiniteListStatus: ({
    hasMore,
    loading,
    error,
    onLoadMore,
    loadingFallback,
  }: {
    hasMore: boolean;
    loading: boolean;
    error: boolean;
    onLoadMore: () => void;
    loadingFallback: ReactNode;
  }) => (
    <>
      {loading ? loadingFallback : null}
      {hasMore ? (
        <button disabled={loading} onClick={onLoadMore}>
          {error ? "重试下一页" : "加载下一页"}
        </button>
      ) : null}
    </>
  ),
}));

const store: Store = {
  id: "6",
  name: "测试店铺",
  address: "测试地址",
  logoUrl: "",
  themeColor: "",
};

function template(id: string, title: string): ProductTemplate {
  return {
    id,
    title,
    description: "",
    storeId: store.id,
    barcode: id,
    priceCents: 100,
    mainImageUrl: "",
    updatedAt: "2026-10-06T00:00:00Z",
  };
}

function page(
  id: string,
  title: string,
  currentPage = 1,
  totalCount = 1,
): PageResult<ProductTemplate> {
  return {
    items: [template(id, title)],
    currentPage,
    pageSize: 1,
    totalCount,
    hasMore: currentPage < totalCount,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let root: Root;
let container: HTMLDivElement;
let initialPage: PageResult<ProductTemplate>;
const categories: ProductCategory[] = [
  { id: "10", storeId: store.id, parentId: null, name: "饮料", sortOrder: 0 },
  { id: "11", storeId: store.id, parentId: "10", name: "瓶装水", sortOrder: 0 },
  { id: "20", storeId: store.id, parentId: null, name: "零食", sortOrder: 1 },
  { id: "21", storeId: store.id, parentId: "20", name: "饼干", sortOrder: 0 },
];

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  clearResourceCache();
  listProductTemplatesPage.mockReset();
  refresh.mockReset();
  toastError.mockReset();
  initialPage = page("1", "原始商品", 1, 3);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(withCart = false) {
  await act(async () =>
    root.render(
      <ErrandShop
        dataSource="local"
        connectBaseUrl="/api/connect"
        store={store}
        initialPage={initialPage}
        categories={categories}
        initialCategoryId="11"
        hasUncategorizedProducts
        error={null}
        editInitialItems={
          withCart
            ? [
                {
                  template: template("99", "已选商品"),
                  quantity: 2,
                  serviceFeePerUnitCents: 125,
                },
              ]
            : undefined
        }
      />,
    ),
  );
}

function searchInput() {
  return container.querySelector<HTMLInputElement>(
    'input[aria-label="搜索商品名称"]',
  )!;
}

async function enterInput(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function enter(value: string) {
  await enterInput(searchInput(), value);
}

async function click(label: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (item) =>
      item.textContent === label || item.getAttribute("aria-label") === label,
  );
  expect(button).toBeDefined();
  await act(async () => button!.click());
}

async function submit() {
  const form = container.querySelector('form[aria-label="店铺商品搜索"]');
  expect(form).not.toBeNull();
  await act(async () => {
    form!.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

describe("desktop shop title full text search", () => {
  it("clears the root and child when selecting uncategorized products", async () => {
    listProductTemplatesPage.mockResolvedValue(page("2", "历史商品"));
    await render();
    await click("未分类");

    expect(container.textContent).not.toContain("瓶装水");
    expect(container.textContent).toContain("历史商品");
    expect(listProductTemplatesPage).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, categoryFilterMode: "uncategorized" }),
    );
  });

  it("shows a retry when a category request without a keyword fails", async () => {
    listProductTemplatesPage
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(page("2", "新分类商品"));
    await render();
    await click("零食");
    await click("重新加载");
    expect(container.textContent).toContain("新分类商品");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, categoryId: "21" }),
    );
  });

  it("changes the root category and requests its first child", async () => {
    listProductTemplatesPage.mockResolvedValue(page("2", "饼干", 1, 1));
    await render();

    expect(container.textContent).toContain("瓶装水");
    expect(container.textContent).not.toContain("饼干");
    await click("零食");

    expect(container.textContent).toContain("饼干");
    await act(async () => Promise.resolve());
    expect(listProductTemplatesPage).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryFilterMode: "category",
        categoryId: "21",
      }),
    );
  });
  it("only searches after submission and keeps pagination bound to the submitted keyword", async () => {
    const first = deferred<PageResult<ProductTemplate>>();
    listProductTemplatesPage
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(page("3", "搜索第二页", 2, 3));
    await render();
    await enter("  香氛洗衣液  ");
    expect(listProductTemplatesPage).not.toHaveBeenCalled();
    expect(container.textContent).toContain("原始商品");
    await click("搜索");
    expect(listProductTemplatesPage).toHaveBeenCalledExactlyOnceWith({
      dataSource: "local",
      connectBaseUrl: "/api/connect",
      storeId: "6",
      keyword: "香氛洗衣液",
      searchMode: "titleFullText",
      categoryFilterMode: "category",
      categoryId: "11",
      page: 1,
      pageSize: 1,
    });
    expect(container.textContent).not.toContain("原始商品");
    expect(container.textContent).not.toContain("暂无");
    await act(async () => first.resolve(page("2", "搜索第一页", 1, 3)));
    await enter("未提交的新关键词");
    expect(container.textContent).toContain("搜索第一页");
    await click("加载下一页");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        storeId: "6",
        keyword: "香氛洗衣液",
        searchMode: "titleFullText",
        page: 2,
      }),
    );
    await enter("再次修改草稿");
    expect(listProductTemplatesPage).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("搜索第一页");
    expect(container.textContent).toContain("搜索第二页");
  });

  it("ignores a late first page for a previous submitted keyword", async () => {
    const old = deferred<PageResult<ProductTemplate>>();
    listProductTemplatesPage
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(page("3", "当前搜索商品"));
    await render();
    await enter("旧关键词");
    await submit();
    await enter("新关键词");
    await submit();
    await act(async () => old.resolve(page("2", "迟到的旧商品")));
    expect(container.textContent).toContain("当前搜索商品");
    expect(container.textContent).not.toContain("迟到的旧商品");
  });

  it("ignores a late next page after a different keyword is submitted", async () => {
    const old = deferred<PageResult<ProductTemplate>>();
    listProductTemplatesPage
      .mockResolvedValueOnce(page("2", "旧搜索第一页", 1, 2))
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(page("4", "新搜索商品"));
    await render();
    await enter("旧关键词");
    await submit();
    await click("加载下一页");
    await enter("新关键词");
    await submit();
    await act(async () => old.resolve(page("3", "旧搜索第二页", 2, 2)));
    expect(container.textContent).toContain("新搜索商品");
    expect(container.textContent).not.toContain("旧搜索第二页");
  });

  it("restores the initial list on clear and ignores a pending search while ordinary pagination resumes", async () => {
    const old = deferred<PageResult<ProductTemplate>>();
    listProductTemplatesPage
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(page("3", "普通商品第二页", 2, 3));
    await render();
    await enter("香氛");
    await submit();
    await click("清空搜索");
    expect(searchInput().value).toBe("");
    expect(container.textContent).toContain("原始商品");
    await act(async () => old.resolve(page("2", "清空后的迟到商品")));
    expect(container.textContent).not.toContain("清空后的迟到商品");
    await click("加载下一页");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: "",
        storeId: "6",
        searchMode: "titleFullText",
        page: 2,
      }),
    );
    expect(container.textContent).toContain("普通商品第二页");
  });

  it("retries a failed search locally while preserving cart quantity, fee drafts and deadline", async () => {
    listProductTemplatesPage
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(page("2", "重试商品"));
    await render(true);
    const fee = container.querySelector<HTMLInputElement>("#fee-99")!;
    const deadline =
      container.querySelector<HTMLInputElement>("#errand-deadline")!;
    const originalDeadline = deadline.value;
    await enterInput(fee, "2.75");
    await click("增加已选商品数量");
    await enter("洗衣液");
    await submit();
    expect(container.textContent).toContain("商品搜索失败");
    expect(container.querySelector("aside")!.textContent).toContain("已选商品");
    expect(container.querySelector("aside")!.textContent).toContain(
      "1 种 · 3 件",
    );
    expect(fee.value).toBe("2.75");
    expect(deadline.value).toBe(originalDeadline);
    await click("重新加载");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ keyword: "洗衣液", page: 1 }),
    );
    expect(container.textContent).toContain("重试商品");
    expect(refresh).not.toHaveBeenCalled();
    await click("清空搜索");
    expect(container.querySelector("aside")!.textContent).toContain(
      "1 种 · 3 件",
    );
    expect(fee.value).toBe("2.75");
  });

  it("keeps appended results when the cart causes a render and retries a failed next page", async () => {
    listProductTemplatesPage
      .mockResolvedValueOnce(page("2", "保留第一页", 1, 2))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(page("3", "第二页重试商品", 2, 2));
    await render(true);
    await enter("香氛");
    await submit();
    await click("加载下一页");
    expect(container.textContent).toContain("保留第一页");
    await click("重试下一页");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ keyword: "香氛", page: 2 }),
    );
    await enterInput(
      container.querySelector<HTMLInputElement>("#fee-99")!,
      "3.50",
    );
    await click("增加已选商品数量");
    expect(container.textContent).toContain("保留第一页");
    expect(container.textContent).toContain("第二页重试商品");
    expect(listProductTemplatesPage).toHaveBeenCalledTimes(3);
  });

  it("refreshes the same submitted keyword and after a new parent initial page arrives", async () => {
    listProductTemplatesPage
      .mockResolvedValueOnce(page("2", "首次商品"))
      .mockResolvedValueOnce(page("3", "主动重搜商品"))
      .mockResolvedValueOnce(page("4", "父页面刷新商品"));
    await render();
    await enter("香氛");
    await submit();
    await click("搜索");
    expect(container.textContent).toContain("主动重搜商品");
    initialPage = page("1", "更新的原始商品", 1, 3);
    await render();
    expect(listProductTemplatesPage).toHaveBeenCalledTimes(3);
    expect(container.textContent).toContain("父页面刷新商品");
  });

  it("prevents IME confirmation from submitting but accepts ordinary Enter submission", async () => {
    listProductTemplatesPage.mockResolvedValue(page("2", "回车搜索商品"));
    await render();
    await enter("香氛");
    for (const options of [
      { isComposing: true, keyCode: 13 },
      { isComposing: false, keyCode: 229 },
    ]) {
      const key = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
        ...options,
      });
      await act(async () => {
        searchInput().dispatchEvent(key);
      });
      expect(key.defaultPrevented).toBe(true);
    }
    expect(listProductTemplatesPage).not.toHaveBeenCalled();
    const enterKey = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      searchInput().dispatchEvent(enterKey);
    });
    if (!enterKey.defaultPrevented) await submit();
    expect(listProductTemplatesPage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ keyword: "香氛", page: 1 }),
    );
  });

  it("rejects oversized keywords without replacing the current list", async () => {
    await render();
    await enter("水".repeat(201));
    await submit();
    expect(toastError).toHaveBeenCalledWith("搜索关键词不能超过 200 个字符");
    expect(listProductTemplatesPage).not.toHaveBeenCalled();
    expect(container.textContent).toContain("原始商品");
  });

  it("opens product details from the card title trigger without triggering from add-to-cart", async () => {
    await render();
    await click("加入清单");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();

    const trigger = container.querySelector<HTMLButtonElement>(
      "button[data-card-trigger]",
    );
    expect(trigger?.textContent).toBe("原始商品");
    await act(async () => trigger!.click());
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
      "原始商品",
    );
  });

  it("chains sibling subcategories then next root categories and syncs sticky tabs on scroll", async () => {
    const richCategories: ProductCategory[] = [
      { id: "10", storeId: store.id, parentId: null, name: "饮料", sortOrder: 0 },
      { id: "11", storeId: store.id, parentId: "10", name: "瓶装水", sortOrder: 0 },
      { id: "12", storeId: store.id, parentId: "10", name: "碳酸饮料", sortOrder: 1 },
      { id: "20", storeId: store.id, parentId: null, name: "零食", sortOrder: 1 },
      { id: "21", storeId: store.id, parentId: "20", name: "饼干", sortOrder: 0 },
    ];
    initialPage = page("1", "矿泉水", 1, 1);
    listProductTemplatesPage
      .mockResolvedValueOnce(page("2", "可乐", 1, 1))
      .mockResolvedValueOnce(page("3", "苏打饼干", 1, 1));

    await act(async () =>
      root.render(
        <ErrandShop
          dataSource="local"
          connectBaseUrl="/api/connect"
          store={store}
          initialPage={initialPage}
          categories={richCategories}
          initialCategoryId="11"
          hasUncategorizedProducts={false}
          error={null}
        />,
      ),
    );

    await click("加载下一页");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: "12", page: 1 }),
    );
    await click("加载下一页");
    expect(listProductTemplatesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: "21", page: 1 }),
    );

    expect(container.textContent).toContain("矿泉水");
    expect(container.textContent).toContain("可乐");
    expect(container.textContent).toContain("苏打饼干");

    const section11 = container.querySelector<HTMLElement>(
      '[data-category-section="11"]',
    )!;
    const section12 = container.querySelector<HTMLElement>(
      '[data-category-section="12"]',
    )!;
    const section21 = container.querySelector<HTMLElement>(
      '[data-category-section="21"]',
    )!;
    const makeRect = (top: number) =>
      ({
        top,
        bottom: top + 240,
        left: 0,
        right: 600,
        width: 600,
        height: 240,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;

    vi.spyOn(section11, "getBoundingClientRect").mockReturnValue(makeRect(-240));
    vi.spyOn(section12, "getBoundingClientRect").mockReturnValue(makeRect(80));
    vi.spyOn(section21, "getBoundingClientRect").mockReturnValue(makeRect(360));
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });

    expect(
      container
        .querySelector('[data-category-tab="12"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(container.querySelector("h2")?.textContent).toBe("商品分类");
    expect(
      container
        .querySelector('[data-root-tab="10"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");

    vi.spyOn(section11, "getBoundingClientRect").mockReturnValue(makeRect(-520));
    vi.spyOn(section12, "getBoundingClientRect").mockReturnValue(makeRect(-260));
    vi.spyOn(section21, "getBoundingClientRect").mockReturnValue(makeRect(60));
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });

    expect(
      container
        .querySelector('[data-root-tab="20"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      container
        .querySelector('[data-category-tab="21"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
