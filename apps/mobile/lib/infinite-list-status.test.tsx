// @vitest-environment jsdom

import React, { act, useMemo, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WestPocket } from "@sast-shop/api";
import { InfiniteListStatus } from "@workspace/ui/components/infinite-list-status";
import { useCategoryProductFeed } from "@workspace/ui/hooks/use-category-product-feed";
import { clearResourceCache } from "@workspace/ui/lib/resource-cache";
import { PocketList } from "../components/pocket/pocket-list";

const rpc = vi.hoisted(() => ({
  listMyPockets: vi.fn(),
}));

vi.mock("@sast-shop/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sast-shop/api")>()),
  listMyPockets: rpc.listMyPockets,
}));
vi.mock("../components/mobile-link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("../components/brand-illustration", () => ({
  BrandIllustration: () => <div aria-hidden="true" />,
}));
vi.mock("../components/transaction-agreement-provider", () => ({
  useTransactionAgreement: () => ({
    ensureAgreement: vi.fn().mockResolvedValue(true),
  }),
}));

let root: Root;
let container: HTMLDivElement;
let enterViewport: (entries: Array<{ isIntersecting: boolean }>) => void;

function makePocket(id: string, title: string): WestPocket {
  return {
    id,
    ownerId: "1",
    title,
    status: "collecting",
    totalCents: 2500,
    participantCount: 2,
    ownerShareCents: 1250,
    receivableCents: 1250,
    revision: "1",
    lifecycleRound: "1",
    isOwner: true,
    owner: { id: "1", name: "发起人", avatarUrl: "" },
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
    publishedAt: "2026-11-01T10:00:00Z",
    cancelReason: "",
  };
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  clearResourceCache();
  rpc.listMyPockets.mockReset();
  enterViewport = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(
        callback: (entries: Array<{ isIntersecting: boolean }>) => void,
      ) {
        enterViewport = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  clearResourceCache();
  vi.unstubAllGlobals();
});

describe("InfiniteListStatus end message gating", () => {
  it("only renders the end message when showEndMessage is true and there are no errors", async () => {
    const baseProps = {
      hasMore: false,
      loading: false,
      error: false,
      hasItems: true,
      onLoadMore: vi.fn(),
      loadingFallback: <div>加载中</div>,
    };

    await act(async () =>
      root.render(<InfiniteListStatus {...baseProps} showEndMessage={false} />),
    );
    expect(container.textContent).not.toContain("已经到底了");

    await act(async () =>
      root.render(<InfiniteListStatus {...baseProps} showEndMessage error />),
    );
    expect(container.textContent).not.toContain("已经到底了");

    await act(async () =>
      root.render(<InfiniteListStatus {...baseProps} showEndMessage />),
    );
    expect(container.textContent).toBe("已经到底了");
  });
});

describe("useCategoryProductFeed loadedPages", () => {
  function CategoryFeedHarness({
    orderedCategoryKeys,
    loadCategoryPage,
    enableAutoAdvance,
    hasMore = false,
  }: {
    orderedCategoryKeys: readonly string[];
    loadCategoryPage: (
      categoryKey: string,
      page: number,
    ) => Promise<{
      items: Array<{ id: string; title: string }>;
      currentPage: number;
      pageSize: number;
      totalCount: number;
      hasMore: boolean;
    }>;
    enableAutoAdvance: boolean;
    hasMore?: boolean;
  }) {
    const initialPage = useMemo(
      () => ({
        items: [{ id: "1", title: "商品 A" }],
        currentPage: 1,
        pageSize: 1,
        totalCount: hasMore ? 2 : 1,
        hasMore,
      }),
      [hasMore],
    );
    const feed = useCategoryProductFeed({
      anchorCategoryKey: orderedCategoryKeys[0]!,
      orderedCategoryKeys,
      initialPage,
      loadCategoryPage,
      getKey: (item) => item.id,
      identity: `${orderedCategoryKeys.join(",")}:${enableAutoAdvance}:${hasMore}`,
      enableAutoAdvance,
    });

    return (
      <div>
        <InfiniteListStatus
          hasMore={feed.hasMore}
          loading={feed.loadingMore}
          error={feed.loadMoreError}
          hasItems={feed.totalLoadedCount > 0}
          showEndMessage={feed.loadedPages > 1}
          onLoadMore={() => void feed.loadMore()}
          loadingFallback={<div>加载中</div>}
        />
      </div>
    );
  }

  it("hides the end message on a single category single page and shows it after auto-advancing", async () => {
    const loadCategoryPage = vi.fn().mockResolvedValue({
      items: [{ id: "2", title: "商品 B" }],
      currentPage: 1,
      pageSize: 10,
      totalCount: 1,
      hasMore: false,
    });

    await act(async () =>
      root.render(
        <CategoryFeedHarness
          orderedCategoryKeys={["cat-1"]}
          loadCategoryPage={loadCategoryPage}
          enableAutoAdvance={false}
        />,
      ),
    );
    expect(container.textContent).not.toContain("已经到底了");

    await act(async () =>
      root.render(
        <CategoryFeedHarness
          orderedCategoryKeys={["cat-1", "cat-2"]}
          loadCategoryPage={loadCategoryPage}
          enableAutoAdvance
        />,
      ),
    );
    expect(container.textContent).not.toContain("已经到底了");

    await act(async () => enterViewport([{ isIntersecting: true }]));
    expect(loadCategoryPage).toHaveBeenCalledWith("cat-2", 1);
    expect(container.textContent).toContain("已经到底了");
  });
});

describe("PocketList end message", () => {
  it("hides the end message for a single page and shows it after loading page 2", async () => {
    rpc.listMyPockets.mockResolvedValueOnce({
      pockets: [makePocket("p1", "聚餐一")],
      nextPageToken: "",
    });

    await act(async () =>
      root.render(<PocketList perspective="owner" refreshKey="single" />),
    );
    expect(container.textContent).toContain("聚餐一");
    expect(container.textContent).not.toContain("已经到底了");

    clearResourceCache();
    rpc.listMyPockets
      .mockResolvedValueOnce({
        pockets: [makePocket("p1", "聚餐一")],
        nextPageToken: "cursor-2",
      })
      .mockResolvedValueOnce({
        pockets: [makePocket("p2", "聚餐二")],
        nextPageToken: "",
      });

    await act(async () =>
      root.render(<PocketList perspective="owner" refreshKey="multi" />),
    );
    expect(container.textContent).toContain("聚餐一");
    expect(container.textContent).not.toContain("已经到底了");

    await act(async () => enterViewport([{ isIntersecting: true }]));
    expect(container.textContent).toContain("聚餐二");
    expect(container.textContent).toContain("已经到底了");
  });
});
