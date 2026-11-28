import { afterEach, describe, expect, it, vi } from "vitest";
import { FeatureUnavailableError, ValidationError } from "../errors";
import { createStore, getStore, listStores, updateStore } from "./catalog";
import { listProductTemplates } from "./product-templates";

const mockOptions = {
  dataSource: "mock" as const,
  connectBaseUrl: "http://127.0.0.1:6660",
};

describe("catalog service", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a store through fauxrpc and maps the returned store", async () => {
    let requestBody: unknown;
    const fetchMock = vi.fn(
      async (input: string | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.url;
        const pathname = new URL(url).pathname;

        if (pathname.includes("CreateStore")) {
          const body =
            input instanceof Request ? input.clone().body : init?.body;
          const text =
            typeof body === "string"
              ? body
              : ArrayBuffer.isView(body)
                ? new TextDecoder().decode(body)
                : "";
          requestBody = JSON.parse(text);
          return stubJsonResponse({
            store: {
              id: "3099",
              name: "SAST 新店",
              address: "仙林校区大学生活动中心",
              logoUrl: "https://example.test/store/new.png",
              themeColor: "#0071e3",
            },
          });
        }

        return stubJsonResponse(
          { code: "unimplemented", message: "unexpected request" },
          { status: 404 },
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createStore(
        {
          name: "  SAST 新店  ",
          address: "  仙林校区大学生活动中心  ",
          logoUrl: "https://example.test/store/new.png",
          themeColor: "#0071e3",
        },
        mockOptions,
      ),
    ).resolves.toEqual({
      id: "3099",
      name: "SAST 新店",
      address: "仙林校区大学生活动中心",
      logoUrl: "https://example.test/store/new.png",
      themeColor: "#0071e3",
    });
    expect(requestBody).toEqual({
      name: "SAST 新店",
      address: "仙林校区大学生活动中心",
      logoUrl: "https://example.test/store/new.png",
      themeColor: "#0071e3",
    });
  });

  it("validates store creation input before requesting", async () => {
    await expect(
      createStore(
        { name: " ", address: "仙林校区", logoUrl: "", themeColor: "#0071e3" },
        mockOptions,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      createStore(
        { name: "新店", address: " ", logoUrl: "", themeColor: "#0071e3" },
        mockOptions,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      createStore(
        {
          name: "新店",
          address: "仙林校区",
          logoUrl: "not-a-url",
          themeColor: "#0071e3",
        },
        mockOptions,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      createStore(
        { name: "新店", address: "仙林校区", logoUrl: "", themeColor: "blue" },
        mockOptions,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("updates only selected store fields and permits clearing the logo", async () => {
    let requestBody: unknown;
    const fetchMock = vi.fn(
      async (input: string | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.url;
        expect(new URL(url).pathname).toBe(
          "/sast.sastshopv2.catalog.v1.CatalogService/UpdateStore",
        );
        const body =
          typeof input === "string" ? init?.body : await input.clone().text();
        requestBody = JSON.parse(
          body instanceof Uint8Array
            ? new TextDecoder().decode(body)
            : String(body),
        );
        return stubJsonResponse({
          store: {
            id: "3001",
            name: "新名称",
            address: "原地址",
            logoUrl: "",
            themeColor: "#c9431f",
          },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      updateStore(
        { id: "3001", patch: { name: " 新名称 ", logoUrl: "" } },
        mockOptions,
      ),
    ).resolves.toEqual({
      id: "3001",
      name: "新名称",
      address: "原地址",
      logoUrl: "",
      themeColor: "#c9431f",
    });
    expect(requestBody).toEqual({
      store: { id: "3001", name: "新名称" },
      updateMask: "name,logoUrl",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("serializes address and theme color using the store field mask", async () => {
    let requestBody: unknown;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | Request, init?: RequestInit) => {
        const body =
          typeof input === "string" ? init?.body : await input.clone().text();
        requestBody = JSON.parse(
          body instanceof Uint8Array
            ? new TextDecoder().decode(body)
            : String(body),
        );
        return stubJsonResponse({
          store: { id: "3001", address: "新地址", themeColor: "#112233" },
        });
      }),
    );
    await updateStore(
      { id: "3001", patch: { address: " 新地址 ", themeColor: " #112233 " } },
      mockOptions,
    );
    expect(requestBody).toEqual({
      store: { id: "3001", address: "新地址", themeColor: "#112233" },
      updateMask: "address,themeColor",
    });
  });

  it.each([
    { id: "0", patch: { name: "新名称" } },
    { id: "01", patch: { name: "新名称" } },
    { id: "9223372036854775808", patch: { name: "新名称" } },
    { id: "3001", patch: {} },
    { id: "3001", patch: { name: " " } },
    { id: "3001", patch: { name: "店".repeat(101) } },
    { id: "3001", patch: { address: " " } },
    { id: "3001", patch: { address: "址".repeat(201) } },
    { id: "3001", patch: { logoUrl: "http://example.test/logo.png" } },
    { id: "3001", patch: { themeColor: "red" } },
    { id: "3001", patch: { name: undefined } },
    { id: "3001", patch: { unsupported: "value" } },
  ])(
    "rejects invalid store update input before requesting: %j",
    async (input) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      await expect(updateStore(input, mockOptions)).rejects.toBeInstanceOf(
        ValidationError,
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("rejects incomplete store update responses and unavailable remote mode", async () => {
    const fetchMock = vi.fn(async () => stubJsonResponse({}));
    vi.stubGlobal("fetch", fetchMock);
    const input = { id: "3001", patch: { name: "新名称" } };
    await expect(updateStore(input, mockOptions)).rejects.toBeInstanceOf(
      FeatureUnavailableError,
    );
    await expect(
      updateStore(input, { dataSource: "remote" }),
    ).rejects.toBeInstanceOf(FeatureUnavailableError);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("keeps store creation unavailable for the remote data source", async () => {
    await expect(
      createStore(
        {
          name: "新店",
          address: "仙林校区",
          logoUrl: "",
          themeColor: "#0071e3",
        },
        { dataSource: "remote" },
      ),
    ).rejects.toBeInstanceOf(FeatureUnavailableError);
  });

  it("rejects an incomplete create-store response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => stubJsonResponse({})),
    );

    await expect(
      createStore(
        {
          name: "新店",
          address: "仙林校区",
          logoUrl: "",
          themeColor: "#c9431f",
        },
        mockOptions,
      ),
    ).rejects.toBeInstanceOf(FeatureUnavailableError);
  });

  it("lists stores and product templates through fauxrpc in mock mode", async () => {
    const fetchMock = vi.fn(async (input: string | Request) => {
      const url = typeof input === "string" ? input : input.url;
      const pathname = new URL(url).pathname;

      if (pathname.includes("GetStoreList")) {
        return stubJsonResponse({
          stores: [
            {
              id: "3001",
              name: "SAST 小卖部",
              address: "仙林校区活动室",
              logoUrl: "https://example.test/store/sast.png",
              themeColor: "#0071e3",
            },
          ],
        });
      }

      if (pathname.includes("GetProductTemplateList")) {
        return stubJsonResponse({
          productTemplates: [
            {
              id: "4001",
              title: "矿泉水",
              description: "550ml",
              priceCents: 200,
              storeId: "3001",
              mainImageUrl: "https://example.test/products/water.png",
              barcode: "690000000001",
              updatedAt: "2026-06-09T00:00:00Z",
            },
          ],
          currentPage: 1,
          totalCount: 1,
        });
      }

      return stubJsonResponse(
        { code: "unimplemented", message: "unexpected request" },
        { status: 404 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const [store] = await listStores(mockOptions);
    const templates = await listProductTemplates({
      ...mockOptions,
      storeId: store?.id,
    });

    expect(store).toMatchObject({
      id: "3001",
      name: "SAST 小卖部",
    });
    expect(templates).toHaveLength(1);
    expect(templates[0]).toMatchObject({
      id: "4001",
      storeId: "3001",
      title: "矿泉水",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loads a single store via CatalogService.GetStore and validates IDs", async () => {
    const fetchMock = vi.fn(async (input: string | Request) => {
      const url = typeof input === "string" ? input : input.url;
      expect(new URL(url).pathname).toBe(
        "/sast.sastshopv2.catalog.v1.CatalogService/GetStore",
      );
      return stubJsonResponse({
        store: {
          id: "3001",
          name: "SAST 小卖部",
          address: "仙林校区活动室",
          logoUrl: "https://example.test/store/sast.png",
          themeColor: "#0071e3",
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(getStore("0", mockOptions)).rejects.toThrow("店铺 ID 不正确");
    expect(fetchMock).not.toHaveBeenCalled();

    const store = await getStore("3001", mockOptions);
    expect(store).toEqual({
      id: "3001",
      name: "SAST 小卖部",
      address: "仙林校区活动室",
      logoUrl: "https://example.test/store/sast.png",
      themeColor: "#0071e3",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

function stubJsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json",
      ...init.headers,
    },
  });
}
