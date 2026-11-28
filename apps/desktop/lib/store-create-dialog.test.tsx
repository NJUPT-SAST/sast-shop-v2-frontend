// @vitest-environment jsdom

import React, { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "@sast-shop/api";
import { StoreCreateDialog } from "../components/store-create-dialog";

const router = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@sast-shop/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sast-shop/api")>()),
  createStore: vi.fn(),
}));
vi.mock("../lib/product-image-upload", () => ({
  uploadProductImage: vi.fn(),
}));
vi.mock("@workspace/ui/components/dialog", () => {
  const Content = ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
      open ? <div role="dialog">{children}</div> : null,
    DialogTrigger: Content,
    DialogContent: Content,
    DialogHeader: Content,
    DialogFooter: Content,
    DialogTitle: Content,
    DialogDescription: Content,
  };
});

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(createStore).mockReset();
  router.refresh.mockReset();
  router.push.mockReset();
  router.replace.mockReset();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function setControlValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("desktop StoreCreateDialog", () => {
  it("validates required fields, marks aria-invalid, and focuses the first invalid control", async () => {
    await act(async () =>
      root.render(
        <StoreCreateDialog
          open
          onOpenChange={vi.fn()}
          dataSource="mock"
          connectBaseUrl="http://127.0.0.1:6660"
          returnTo="/group"
        />,
      ),
    );

    const form = container.querySelector("form")!;
    expect(form.noValidate).toBe(true);

    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });

    const nameInput = container.querySelector<HTMLInputElement>(
      "#desktop-dialog-store-name",
    )!;
    expect(createStore).not.toHaveBeenCalled();
    expect(nameInput.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(nameInput);
    expect(container.textContent).toContain("请输入店铺名称");
    expect(container.textContent).toContain("请输入店铺地址");
  });

  it("submits trimmed fields once and prevents duplicate requests while pending", async () => {
    let finish!: (store: {
      id: string;
      name: string;
      address: string;
      logoUrl: string;
      themeColor: string;
    }) => void;
    vi.mocked(createStore).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    const onOpenChange = vi.fn();
    await act(async () =>
      root.render(
        <StoreCreateDialog
          open
          onOpenChange={onOpenChange}
          dataSource="mock"
          connectBaseUrl="http://127.0.0.1:6660"
          returnTo="/group"
        />,
      ),
    );

    await act(async () => {
      setControlValue(
        container.querySelector<HTMLInputElement>(
          "#desktop-dialog-store-name",
        )!,
        "  新店铺  ",
      );
      setControlValue(
        container.querySelector<HTMLTextAreaElement>(
          "#desktop-dialog-store-address",
        )!,
        "  仙林校区  ",
      );
    });

    const form = container.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });

    expect(createStore).toHaveBeenCalledTimes(1);
    expect(createStore).toHaveBeenCalledWith(
      expect.objectContaining({ name: "新店铺", address: "仙林校区" }),
      expect.anything(),
    );

    await act(async () =>
      finish({
        id: "3099",
        name: "新店铺",
        address: "仙林校区",
        logoUrl: "",
        themeColor: "#c9431f",
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
