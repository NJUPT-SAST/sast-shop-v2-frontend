// @vitest-environment jsdom

import React, { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import {
  ProfileDialogsProvider,
  useProfileDialogs,
} from "../components/profile-dialogs-provider";

const { drawerHistoryEvents, addressFormClose } = vi.hoisted(() => ({
  drawerHistoryEvents: new WeakSet<PopStateEvent>(),
  addressFormClose: { current: undefined as undefined | (() => void) },
}));
vi.mock("@workspace/ui/lib/drawer-history", () => ({
  isDrawerHistoryPopState: (event: PopStateEvent) =>
    drawerHistoryEvents.has(event),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
  useRouter: () => ({
    replace: (href: string) => window.history.replaceState(null, "", href),
  }),
}));

// Keep the real provider, API requests and controls; omit portal/animation behavior.
vi.mock("@workspace/ui/components/responsive-dialog", () => {
  const Content = ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  );
  return {
    ResponsiveDialog: ({
      open,
      onOpenChange,
      children,
    }: {
      open: boolean;
      onOpenChange: (open: boolean) => void;
      children: ReactNode;
    }) => {
      function containsTitle(node: ReactNode): boolean {
        if (node === "添加地址" || node === "编辑地址") return true;
        if (Array.isArray(node)) return node.some(containsTitle);
        if (React.isValidElement<{ children?: ReactNode }>(node))
          return containsTitle(node.props.children);
        return false;
      }
      if (containsTitle(children))
        addressFormClose.current = () => onOpenChange(false);
      return open ? (
        <div role="dialog">
          {children}
          <button onClick={() => onOpenChange(false)}>关闭抽屉</button>
        </div>
      ) : null;
    },
    ResponsiveDialogContent: Content,
    ResponsiveDialogDescription: Content,
    ResponsiveDialogFooter: Content,
    ResponsiveDialogHeader: Content,
    ResponsiveDialogTitle: Content,
  };
});

const qrPath = "/sast.sastshopv2.payment.v1.QrCodeService/GetQrCode";
const addressPath = "/sast.sastshopv2.user.v1.AddressService/GetAddress";
const updateAddressPath =
  "/sast.sastshopv2.user.v1.AddressService/UpdateAddress";
const deleteAddressPath =
  "/sast.sastshopv2.user.v1.AddressService/DeleteAddress";
const qrCode = {
  id: "2001",
  channel: "CHANNEL_WECHAT",
  content: "wxp://current-user",
};
const address = {
  id: "1001",
  recipientName: "南邮同学",
  recipientPhone: "13800000001",
  province: "江苏省",
  city: "南京市",
  district: "栖霞区",
  detailAddress: "南邮仙林校区",
  isDefault: true,
};

function Menu() {
  const { openQrCodeDialog, openAddressDialog, openPaymentPreferenceDialog } =
    useProfileDialogs();
  return (
    <>
      <button onClick={openQrCodeDialog}>打开收款码</button>
      <button onClick={openAddressDialog}>打开地址簿</button>
      <button onClick={openPaymentPreferenceDialog}>打开默认支付方式</button>
    </>
  );
}

let container: HTMLDivElement;
let root: Root;
let requests: { path: string; body: unknown }[];
let qrResponse: () => Response;
let addressResponse: () => Response;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.history.replaceState(null, "", "/profile");
  addressFormClose.current = undefined;
  requests = [];
  qrResponse = () => jsonResponse({ qrCodes: [qrCode] });
  addressResponse = () =>
    jsonResponse({ code: "internal", message: "unavailable" }, 500);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | Request, init?: RequestInit) => {
      // Only inspect the payload; Node Request cannot consume jsdom's AbortSignal.
      const request = new Request(input, { ...init, signal: undefined });
      const path = new URL(request.url).pathname;
      requests.push({ path, body: JSON.parse(await request.text()) });
      if (path === qrPath) return qrResponse();
      if (path === addressPath) return addressResponse();

      // Real users need neither the smoke user 10001 nor a working address service
      // to manage their QR codes.
      return jsonResponse({ code: "internal", message: "unavailable" }, 500);
    }),
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

describe("address form failures", () => {
  it("shows field errors and focuses the first invalid field", async () => {
    addressResponse = () => jsonResponse({ shippingAddresses: [] });
    await renderProvider();
    await click("打开地址簿");
    await click("添加地址");
    await click("保存");

    expect(container.textContent).toContain("请输入收货人");
    expect(container.textContent).toContain("请输入正确的手机号");
    expect(document.activeElement?.id).toBe("recipientName");
    expect(requests.map((request) => request.path)).toEqual([addressPath]);
  });

  it("keeps the edit drawer and its values visible when saving fails", async () => {
    addressResponse = () => jsonResponse({ shippingAddresses: [address] });
    await renderProvider();
    await click("打开地址簿");
    await act(async () => {
      container
        .querySelector<HTMLElement>('[aria-label="编辑南邮同学的地址"]')
        ?.click();
    });
    const input = container.querySelector<HTMLInputElement>("#recipientName")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      setter.call(input, "新收货人");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("保存");

    expect(requests.some((request) => request.path === updateAddressPath)).toBe(
      true,
    );
    expect(container.textContent).toContain("编辑地址");
    expect(
      container.querySelector<HTMLInputElement>("#recipientName")?.value,
    ).toBe("新收货人");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "unavailable",
    );
  });

  it("shows delete failures in the confirmation drawer", async () => {
    addressResponse = () => jsonResponse({ shippingAddresses: [address] });
    await renderProvider();
    await click("打开地址簿");
    await act(async () => {
      container
        .querySelector<HTMLElement>('[aria-label="编辑南邮同学的地址"]')
        ?.click();
    });
    await click("删除地址");
    await click("删除地址");

    expect(requests.some((request) => request.path === deleteAddressPath)).toBe(
      true,
    );
    expect(container.textContent).toContain(
      "删除后，这个收货地址不会再出现在地址簿中",
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "unavailable",
    );
  });

  it("does not carry an address save error into the QR drawer", async () => {
    addressResponse = () => jsonResponse({ shippingAddresses: [address] });
    await renderProvider();
    await click("打开地址簿");
    await act(async () => {
      container
        .querySelector<HTMLElement>('[aria-label="编辑南邮同学的地址"]')
        ?.click();
    });
    await click("保存");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();

    await click("关闭抽屉");
    await click("关闭抽屉");
    await click("打开收款码");

    expect(
      container.querySelector('[aria-label="更改微信支付收款码"]'),
    ).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("exposes visible set-default, edit, and delete actions directly on address cards", async () => {
    const secondaryAddress = {
      ...address,
      id: "1002",
      recipientName: "备用联系人",
      detailAddress: "南邮三牌楼校区教学主楼",
      isDefault: false,
    };
    addressResponse = () =>
      jsonResponse({ shippingAddresses: [secondaryAddress] });
    await renderProvider();
    await click("打开地址簿");

    expect(container.textContent).toContain("设为默认");
    expect(container.textContent).toContain("编辑");
    expect(container.textContent).toContain("删除");

    await click("设为默认");
    expect(requests.some((request) => request.path === updateAddressPath)).toBe(
      true,
    );

    await click("编辑");
    expect(container.textContent).toContain("编辑地址");
    await click("取消");

    await click("删除");
    expect(container.textContent).toContain(
      "删除后，这个收货地址不会再出现在地址簿中",
    );
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderProvider() {
  await act(async () => {
    root.render(
      <ProfileDialogsProvider
        dataSource="local"
        connectBaseUrl="http://localhost"
        overview={null}
        error={null}
      >
        <Menu />
      </ProfileDialogsProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

async function click(label: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent === label,
  );
  expect(button, `Missing button: ${label}`).toBeDefined();
  await act(async () => button!.click());
}

describe("profile drawer loading", () => {
  it("loads only the authenticated user's QR codes when opening 收款码", async () => {
    await renderProvider();
    expect(requests).toEqual([]);
    await click("打开收款码");

    expect(requests).toEqual([{ path: qrPath, body: {} }]);
    expect(
      container.querySelector('[aria-label="更改微信支付收款码"]')?.textContent,
    ).toContain("点击更换收款码");
    expect(
      container.querySelector('[aria-label="上传支付宝收款码"]')?.textContent,
    ).toContain("点击上传收款码");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("keeps both upload controls available when no QR codes are saved", async () => {
    qrResponse = () => jsonResponse({});
    await renderProvider();
    await click("打开收款码");

    expect(
      container.querySelector('[aria-label="上传微信支付收款码"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="上传支付宝收款码"]'),
    ).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("loads QR codes after an address failure without sharing the error state", async () => {
    await renderProvider();
    await click("打开地址簿");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    await click("关闭抽屉");
    await click("打开收款码");

    expect(requests).toEqual([
      { path: addressPath, body: {} },
      { path: qrPath, body: {} },
    ]);
    expect(
      container.querySelector('[aria-label="更改微信支付收款码"]'),
    ).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows genuine QR failures and retries only the QR request", async () => {
    qrResponse = () =>
      jsonResponse({ code: "unavailable", message: "offline" }, 503);
    await renderProvider();
    await click("打开收款码");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(
      container.querySelector('[aria-label="上传微信支付收款码"]'),
    ).toBeNull();

    qrResponse = () => jsonResponse({ qrCodes: [qrCode] });
    await click("重新加载");

    expect(requests).toEqual([
      { path: qrPath, body: {} },
      { path: qrPath, body: {} },
    ]);
    expect(
      container.querySelector('[aria-label="更改微信支付收款码"]'),
    ).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});

describe("payment preference storage failures", () => {
  it("keeps the selected platform unchanged and reports a failed write", async () => {
    const storageDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
    const success = vi.spyOn(toast, "success");
    const error = vi.spyOn(toast, "error");

    try {
      await renderProvider();
      await click("打开默认支付方式");
      const alipay = container.querySelector<HTMLButtonElement>(
        "#payment-platform-alipay",
      );
      expect(alipay).not.toBeNull();
      await act(async () => alipay!.click());

      expect(alipay?.getAttribute("aria-checked")).toBe("false");
      expect(success).not.toHaveBeenCalledWith("默认支付方式已更新");
      expect(error).toHaveBeenCalledWith("浏览器无法保存设置，请检查存储权限");
    } finally {
      if (storageDescriptor) {
        Object.defineProperty(window, "localStorage", storageDescriptor);
      } else {
        Reflect.deleteProperty(window, "localStorage");
      }
    }
  });
});

describe("profile drawer URL synchronization", () => {
  it("preserves the Drawer history marker while replacing the dialog query", async () => {
    await renderProvider();
    window.history.replaceState(
      { drawerMarker: "entry-1", __NA: true },
      "",
      "/profile",
    );
    await click("打开收款码");
    expect(window.location.search).toBe("?dialog=qr-code");
    expect(window.history.state.drawerMarker).toBe("entry-1");
    await click("关闭抽屉");
    expect(window.location.search).toBe("");
    expect(window.history.state.drawerMarker).toBe("entry-1");
  });

  it("ignores consumed Drawer back events and still handles genuine route history", async () => {
    await renderProvider();
    await act(
      async () => new Promise((resolve) => window.setTimeout(resolve, 0)),
    );
    window.history.replaceState(null, "", "/profile?dialog=address");
    const drawerBack = new PopStateEvent("popstate");
    drawerHistoryEvents.add(drawerBack);
    await act(async () => {
      window.dispatchEvent(drawerBack);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"));
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain("地址簿");
  });
});

describe("nested profile drawer closure", () => {
  it("does not reopen the address book after an already closed form reports another close", async () => {
    addressResponse = () => jsonResponse({ shippingAddresses: [] });
    await renderProvider();
    await click("打开地址簿");
    await click("添加地址");
    await click("关闭抽屉");
    expect(container.textContent).toContain("地址簿");
    await click("关闭抽屉");
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => addressFormClose.current?.());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(window.location.search).toBe("");
  });
});
