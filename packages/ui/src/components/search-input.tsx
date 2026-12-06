"use client";

import * as React from "react";
import { RiCloseLine, RiSearchLine } from "@remixicon/react";

import { cn } from "#lib/utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "#components/input-group";

type SearchInputProps = Omit<React.ComponentProps<"input">, "size"> & {
  containerClassName?: string;
  onClear?: () => void;
  clearLabel?: string;
  size?: "default" | "sm";
};

export function SearchInput({
  containerClassName,
  className,
  onClear,
  clearLabel = "清空搜索",
  size = "default",
  type = "search",
  enterKeyHint = "search",
  autoComplete = "off",
  value,
  disabled,
  ...props
}: SearchInputProps) {
  const hasValue =
    typeof value === "string"
      ? value.length > 0
      : typeof value === "number"
        ? true
        : Array.isArray(value)
          ? value.length > 0
          : false;
  const showClear = Boolean(onClear && hasValue && !disabled);

  return (
    <InputGroup
      className={cn(
        "rounded-full border-border/80 bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-ring",
        size === "sm" ? "h-9" : "h-11 md:h-9",
        containerClassName,
      )}
    >
      <InputGroupAddon className="pl-3.5 text-muted-foreground">
        <RiSearchLine aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        type={type}
        enterKeyHint={enterKeyHint}
        autoComplete={autoComplete}
        value={value}
        disabled={disabled}
        className={cn(
          "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
          className,
        )}
        {...props}
      />
      {showClear ? (
        <InputGroupAddon align="inline-end" className="pr-1.5">
          <InputGroupButton
            size="icon-sm"
            aria-label={clearLabel}
            className="rounded-full text-muted-foreground hover:text-foreground"
            onClick={onClear}
          >
            <RiCloseLine aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}
