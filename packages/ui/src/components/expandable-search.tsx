"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  RiArrowLeftLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiSearchLine,
} from "@remixicon/react";
import { cn } from "#lib/utils";

export interface ExpandableSearchProps
  extends Omit<
    React.ComponentProps<"input">,
    "size" | "value" | "onChange"
  > {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
  /** Controlled open state (optional) so parent header can fade/dim sibling DisplayTabBar */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerLabel?: string;
  clearLabel?: string;
  exitLabel?: string;
  history?: readonly string[];
  onSelectHistory?: (term: string) => void;
  onRemoveHistory?: (term: string) => void;
  onClearHistory?: () => void;
  onCommitSearch?: (term: string) => void;
  className?: string;
}

export function ExpandableSearch({
  value,
  onChange,
  onClear,
  open,
  onOpenChange,
  triggerLabel = "搜索",
  clearLabel = "清空搜索",
  exitLabel = "退出搜索",
  history,
  onSelectHistory,
  onRemoveHistory,
  onClearHistory,
  onCommitSearch,
  className,
  type = "search",
  enterKeyHint = "search",
  autoComplete = "off",
  disabled,
  onKeyDown,
  onBlur,
  onFocus,
  ...props
}: ExpandableSearchProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const [managingHistory, setManagingHistory] = React.useState(false);

  const isControlled = open !== undefined;
  const openState = isControlled ? open : internalOpen;
  const expanded = openState || value.length > 0;
  const showOverlay = expanded && value.trim().length === 0;
  const hasHistory = Boolean(history && history.length > 0);
  const showHistory = showOverlay && hasHistory;

  const [prevShowHistory, setPrevShowHistory] = React.useState(showHistory);
  if (prevShowHistory !== showHistory) {
    setPrevShowHistory(showHistory);
    if (!showHistory && managingHistory) {
      setManagingHistory(false);
    }
  }

  const containerRef = React.useRef<HTMLElement>(null);
  const historyPanelRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  function setOpen(nextOpen: boolean) {
    if (!isControlled) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  }

  function handleOpen() {
    if (disabled) return;
    setOpen(true);
    inputRef.current?.focus();
  }

  function handleExitSearch() {
    if (value.length > 0) {
      onClear();
    }
    setManagingHistory(false);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleClear() {
    setOpen(true);
    setManagingHistory(false);
    onClear();
    inputRef.current?.focus();
  }

  function handleInputFocus(event: React.FocusEvent<HTMLInputElement>) {
    onFocus?.(event);
    setOpen(true);
  }

  function handleInputBlur(event: React.FocusEvent<HTMLInputElement>) {
    onBlur?.(event);
    const nextTarget = event.relatedTarget as Node | null;
    if (
      nextTarget &&
      (containerRef.current?.contains(nextTarget) ||
        historyPanelRef.current?.contains(nextTarget))
    ) {
      return;
    }
    if (value.trim().length === 0 && !managingHistory) {
      setOpen(false);
    }
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      const trimmed = value.trim();
      if (trimmed) {
        onCommitSearch?.(trimmed);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleExitSearch();
    }
  }

  return (
    <>
      {showOverlay && typeof document !== "undefined"
        ? createPortal(
            <div
              data-slot="expandable-search-backdrop"
              data-translucent="overlay"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleExitSearch}
              className="fixed inset-0 z-30 bg-black/20 backdrop-blur-[2px] motion-safe:animate-overlay-in"
              aria-hidden="true"
            />,
            document.body,
          )
        : null}

      <search
        ref={containerRef}
        data-slot="expandable-search"
        data-state={expanded ? "open" : "closed"}
        data-no-tab-swipe="true"
        className={cn(
          "pointer-events-auto absolute top-1/2 right-0 z-10 flex h-11 -translate-y-1/2 items-center transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          expanded ? "w-full" : "w-11",
          className,
        )}
      >
        <div
          className={cn(
            "relative flex h-full w-full items-center overflow-hidden rounded-full border bg-card shadow-xs transition-[border-color,box-shadow,background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            expanded
              ? "border-ring/70 ring-3 ring-ring/15"
              : "border-border/80 hover:bg-secondary/65 active:scale-95 motion-reduce:active:scale-100",
          )}
        >
          <div className="relative flex h-full w-11 shrink-0 items-center justify-center">
            <span
              aria-hidden="true"
              className={cn(
                "flex items-center justify-center text-foreground transition-[opacity,transform] duration-200 motion-reduce:transition-none",
                expanded ? "scale-75 opacity-0" : "scale-100 opacity-100",
              )}
            >
              <RiSearchLine className="size-[18px]" />
            </span>
            <button
              type="button"
              aria-label={exitLabel}
              tabIndex={expanded ? undefined : -1}
              aria-hidden={!expanded || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleExitSearch}
              className={cn(
                "absolute inset-0 inline-flex size-full items-center justify-center rounded-full text-foreground outline-none transition-[opacity,transform,background-color] duration-200 hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                expanded
                  ? "cursor-pointer scale-100 opacity-100"
                  : "pointer-events-none scale-75 opacity-0",
              )}
            >
              <RiArrowLeftLine className="size-[18px]" aria-hidden="true" />
            </button>
          </div>

          <input
            ref={inputRef}
            type={type}
            enterKeyHint={enterKeyHint}
            autoComplete={autoComplete}
            value={value}
            disabled={disabled}
            tabIndex={expanded ? undefined : -1}
            aria-hidden={!expanded || undefined}
            onChange={onChange}
            onFocus={handleInputFocus}
            onBlur={handleInputBlur}
            onKeyDown={handleInputKeyDown}
            {...props}
            className={cn(
              "h-full min-w-0 flex-1 bg-transparent pr-2 text-base text-foreground outline-none placeholder:text-muted-foreground transition-opacity duration-200 disabled:cursor-not-allowed motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
              expanded
                ? "opacity-100 delay-75"
                : "pointer-events-none opacity-0",
            )}
          />

          {expanded && value.length > 0 && !disabled ? (
            <button
              type="button"
              aria-label={clearLabel}
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              className="mr-1.5 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-secondary/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <RiCloseLine className="size-4" aria-hidden="true" />
            </button>
          ) : null}

          <button
            ref={triggerRef}
            type="button"
            aria-label={triggerLabel}
            aria-expanded={expanded}
            disabled={disabled}
            tabIndex={expanded ? -1 : undefined}
            aria-hidden={expanded || undefined}
            onClick={handleOpen}
            className={cn(
              "absolute inset-0 z-10 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
              expanded ? "pointer-events-none" : "cursor-pointer",
            )}
          />
        </div>

        {showHistory ? (
          <div
            ref={historyPanelRef}
            data-slot="expandable-search-history"
            onMouseDown={(event) => event.preventDefault()}
            className="pointer-events-auto absolute inset-x-0 top-[calc(100%+0.625rem)] z-40 rounded-2xl border border-border/60 bg-card p-3.5 shadow-lg shadow-foreground/8 motion-safe:animate-slide-up"
          >
            <div className="flex min-h-8 items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted-foreground">
                最近搜索
              </span>
              {onRemoveHistory || onClearHistory ? (
                managingHistory ? (
                  <div className="flex items-center gap-2">
                    {onClearHistory ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClearHistory();
                          setManagingHistory(false);
                        }}
                        className="cursor-pointer rounded-md px-1.5 py-1 text-xs font-medium text-destructive outline-none transition-colors hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                      >
                        全部清空
                      </button>
                    ) : null}
                    {onClearHistory ? (
                      <span
                        className="h-3 w-px bg-border"
                        aria-hidden="true"
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setManagingHistory(false)}
                      className="cursor-pointer rounded-md px-1.5 py-1 text-xs font-semibold text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                    >
                      完成
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="管理搜索历史"
                    onClick={() => setManagingHistory(true)}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-secondary/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    <RiDeleteBinLine className="size-4" aria-hidden="true" />
                  </button>
                )
              ) : null}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              {history?.map((item) =>
                managingHistory ? (
                  <button
                    key={item}
                    type="button"
                    aria-label={`删除搜索历史 ${item}`}
                    onClick={() => onRemoveHistory?.(item)}
                    className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-secondary/60 px-3 py-1.5 text-sm text-foreground outline-none transition-colors hover:border-destructive/40 active:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    <span className="truncate">{item}</span>
                    <RiCloseLine
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      onSelectHistory?.(item);
                      onCommitSearch?.(item);
                    }}
                    className="max-w-full cursor-pointer truncate rounded-full bg-secondary/80 px-3 py-1.5 text-sm text-foreground outline-none transition-colors hover:bg-secondary active:bg-secondary focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    {item}
                  </button>
                ),
              )}
            </div>
          </div>
        ) : null}
      </search>
    </>
  );
}
