// @vitest-environment jsdom

import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChecklistTransition } from "@workspace/ui/hooks/use-checklist-transition";

interface TestItem {
  id: string;
  done: boolean;
}

function ChecklistHarness({
  initialItems,
  itemCountOverride,
}: {
  initialItems: TestItem[];
  itemCountOverride?: number;
}) {
  const [items, setItems] = useState(initialItems);
  const { containerRef, announcement, getItemProps, runTransition } =
    useChecklistTransition();

  const toggle = (id: string) => {
    runTransition(
      () => {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, done: !item.done } : item,
          ),
        );
      },
      {
        activeItemId: id,
        itemCount: itemCountOverride ?? items.length,
        announcement: `toggled-${id}`,
      },
    );
  };

  const pending = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done);

  return (
    <div ref={containerRef} data-testid="checklist-root">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {pending.length > 0 ? (
        <section>
          <h2>Pending</h2>
          {pending.map((item) => (
            <div key={item.id} {...getItemProps(item.id)}>
              <button type="button" onClick={() => toggle(item.id)}>
                toggle-{item.id}
              </button>
            </div>
          ))}
        </section>
      ) : null}
      {done.length > 0 ? (
        <section>
          <h2>Done</h2>
          {done.map((item) => (
            <div key={item.id} {...getItemProps(item.id)}>
              <button type="button" onClick={() => toggle(item.id)}>
                toggle-{item.id}
              </button>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  delete document.documentElement.dataset.checklistTransition;
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  Reflect.deleteProperty(document, "startViewTransition");
  Reflect.deleteProperty(Element.prototype, "startViewTransition");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(node: React.ReactNode) {
  await act(async () => root.render(node));
}

function getButton(label: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  expect(btn, `Missing button ${label}`).toBeDefined();
  return btn!;
}

describe("useChecklistTransition", () => {
  it("prefers element-scoped startViewTransition when supported", async () => {
    let finishTransition!: () => void;
    const scopedStart = vi.fn((cb: () => void) => {
      cb();
      return {
        ready: Promise.resolve(),
        finished: new Promise<void>((resolve) => {
          finishTransition = resolve;
        }),
      };
    });
    const documentStart = vi.fn();
    Object.defineProperty(Element.prototype, "startViewTransition", {
      configurable: true,
      writable: true,
      value: scopedStart,
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: documentStart,
    });

    await render(
      <ChecklistHarness
        initialItems={[
          { id: "a", done: false },
          { id: "b", done: false },
        ]}
      />,
    );

    await act(async () => getButton("toggle-a").click());
    const rootEl = container.querySelector<HTMLElement>(
      '[data-testid="checklist-root"]',
    )!;
    expect(scopedStart).toHaveBeenCalledTimes(1);
    expect(documentStart).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.checklistTransition).toBeUndefined();
    expect(rootEl.dataset.checklistTransitioning).toBe("true");
    expect(
      container.querySelector<HTMLElement>('[data-checklist-item="a"]')?.dataset
        .checklistActive,
    ).toBe("true");
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      "toggled-a",
    );

    await act(async () => {
      finishTransition();
      await Promise.resolve();
    });
    expect(rootEl.dataset.checklistTransitioning).toBeUndefined();
    expect(
      container.querySelector<HTMLElement>('[data-checklist-item="a"]')?.dataset
        .checklistActive,
    ).toBeUndefined();
  });

  it("falls back to document.startViewTransition and cleans up root attribute safely across overlapping transitions", async () => {
    const finishResolvers: Array<() => void> = [];
    const documentStart = vi.fn((cb: () => void) => {
      cb();
      return {
        ready: Promise.reject(new Error("skipped")),
        finished: new Promise<void>((resolve) => {
          finishResolvers.push(resolve);
        }),
      };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: documentStart,
    });

    await render(
      <ChecklistHarness
        initialItems={[
          { id: "a", done: false },
          { id: "b", done: false },
        ]}
      />,
    );

    await act(async () => getButton("toggle-a").click());
    await act(async () => getButton("toggle-b").click());
    expect(documentStart).toHaveBeenCalledTimes(2);
    expect(document.documentElement.dataset.checklistTransition).toBe("active");

    await act(async () => {
      finishResolvers[0]!();
      await Promise.resolve();
    });
    // Second transition is still active, so root attribute remains set.
    expect(document.documentElement.dataset.checklistTransition).toBe("active");

    await act(async () => {
      finishResolvers[1]!();
      await Promise.resolve();
    });
    expect(document.documentElement.dataset.checklistTransition).toBeUndefined();
  });

  it("uses WAAPI FLIP fallback when View Transitions API is unavailable", async () => {
    const animateSpy = vi.fn(() => ({
      addEventListener: vi.fn(),
    }));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const isDoneSection =
          this.closest("section")?.querySelector("h2")?.textContent === "Done";
        const top = isDoneSection ? 180 : 20;
        return {
          x: 0,
          y: top,
          top,
          left: 0,
          right: 300,
          bottom: top + 60,
          width: 300,
          height: 60,
          toJSON: () => ({}),
        } as DOMRect;
      },
    );
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      writable: true,
      value: animateSpy,
    });

    await render(
      <ChecklistHarness
        initialItems={[
          { id: "a", done: false },
          { id: "b", done: false },
        ]}
      />,
    );

    await act(async () => getButton("toggle-a").click());
    expect(animateSpy).toHaveBeenCalledWith(
      [
        { transform: "translate3d(0px, -160px, 0)" },
        { transform: "translate3d(0, 0, 0)" },
      ],
      expect.objectContaining({ duration: 260 }),
    );
  });

  it("skips transitions when prefers-reduced-motion is reduce or itemCount exceeds 200", async () => {
    const documentStart = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: documentStart,
    });
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );

    await render(<ChecklistHarness initialItems={[{ id: "a", done: false }]} />);
    await act(async () => getButton("toggle-a").click());
    expect(documentStart).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Done");

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false })),
    );
    await render(
      <ChecklistHarness
        key="large"
        initialItems={[{ id: "b", done: false }]}
        itemCountOverride={250}
      />,
    );
    await act(async () => getButton("toggle-b").click());
    expect(documentStart).not.toHaveBeenCalled();
  });
});
