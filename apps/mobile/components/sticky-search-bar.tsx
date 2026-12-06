"use client";

import type { ComponentProps } from "react";
import { cn } from "@workspace/ui/lib/utils";
import { useMobileScrollAtTop } from "./mobile-scroll-context";

type StickySearchBarProps = ComponentProps<"search"> & {
  bordered?: boolean;
};

export function StickySearchBar({
  className,
  bordered = false,
  ...props
}: StickySearchBarProps) {
  const isAtTop = useMobileScrollAtTop();

  return (
    <search
      data-translucent="background"
      data-scrolled={isAtTop ? "false" : "true"}
      className={cn(
        "sticky top-0 z-20 -mx-4 bg-background/92 px-4 py-2 backdrop-blur-md transition-[border-color,box-shadow] md:-mx-6 md:px-6",
        bordered
          ? "border-b border-border/70"
          : !isAtTop && "border-b border-border/60",
        !isAtTop && "shadow-[0_2px_8px_rgba(0,0,0,0.04)]",
        className,
      )}
      {...props}
    />
  );
}
