// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CopyButton } from "@workspace/ui/components/copy-button";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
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

describe("CopyButton", () => {
  it("copies via Clipboard API, announces via external role=status live region, and clears after timeout", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    await act(async () =>
      root.render(<CopyButton value="2718" label="付款标识码" />),
    );

    const button = container.querySelector<HTMLButtonElement>(
      'button[aria-label="复制付款标识码"]',
    )!;
    const liveRegion = container.querySelector('[role="status"]')!;
    expect(button.contains(liveRegion)).toBe(false);

    await act(async () => {
      button.click();
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith("2718");
    expect(button.hasAttribute("data-copied")).toBe(true);
    expect(liveRegion.textContent?.trim()).toBe("付款标识码已复制");

    await act(async () => {
      vi.advanceTimersByTime(1600);
    });
    expect(button.hasAttribute("data-copied")).toBe(false);
    expect(liveRegion.textContent).toBe("");
  });

  it("restores focus when falling back to document.execCommand", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execCommand,
      configurable: true,
    });

    await act(async () =>
      root.render(<CopyButton value="SO-001" label="订单号" />),
    );

    const button = container.querySelector<HTMLButtonElement>(
      'button[aria-label="复制订单号"]',
    )!;
    button.focus();

    await act(async () => {
      button.click();
      await Promise.resolve();
    });

    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.activeElement).toBe(button);
  });
});
