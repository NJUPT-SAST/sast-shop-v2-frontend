"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "#lib/utils";

export type SegmentedControlOption<T extends string = string> = {
  readonly value: T;
  readonly label: string;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  size = "default",
  fullWidth = false,
  className,
}: {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  ariaLabel: string;
  size?: "default" | "sm";
  fullWidth?: boolean;
  className?: string;
}) {
  const optionRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const activeIndex = options.findIndex((option) => option.value === value);

  function selectOption(nextValue: T, moveFocus: boolean) {
    if (nextValue !== value) {
      onValueChange(nextValue);
    }
    if (moveFocus) {
      optionRefs.current[nextValue]?.focus();
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (options.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex === null) return;
    const nextOption = options[nextIndex];
    if (!nextOption) return;
    event.preventDefault();
    selectOption(nextOption.value, true);
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-slot="segmented-control"
      data-no-tab-swipe="true"
      className={cn(
        fullWidth ? "grid w-full" : "inline-grid",
        "relative items-center rounded-xl border border-border/60 bg-muted/85",
        size === "sm" ? "h-9 p-[3px]" : "h-11 p-1 md:h-9 md:p-[3px]",
        className,
      )}
      style={{
        gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))`,
      }}
    >
      {options.length > 0 ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute",
            size === "sm" ? "inset-[3px]" : "inset-1 md:inset-[3px]",
          )}
        >
          <span
            data-slot="segmented-control-thumb"
            className="block h-full rounded-[9px] bg-card shadow-xs ring-1 ring-border/70 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none forced-colors:border-2 forced-colors:border-[Highlight]"
            style={{
              width: `${100 / options.length}%`,
              transform: `translateX(${Math.max(0, activeIndex) * 100}%)`,
            }}
          />
        </span>
      ) : null}

      {options.map((option, index) => {
        const active = value === option.value;
        const tabbable = active || (activeIndex === -1 && index === 0);
        return (
          <button
            key={option.value}
            ref={(node) => {
              optionRefs.current[option.value] = node;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            data-state={active ? "checked" : "unchecked"}
            tabIndex={tabbable ? 0 : -1}
            onClick={() => selectOption(option.value, false)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "relative z-10 inline-flex h-full min-w-0 cursor-pointer items-center justify-center truncate rounded-[9px] px-3 text-sm leading-none whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none",
              active
                ? "font-semibold text-foreground"
                : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
