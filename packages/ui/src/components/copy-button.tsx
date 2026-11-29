"use client";

import * as React from "react";
import { RiCheckLine, RiFileCopyLine } from "@remixicon/react";
import { toast } from "sonner";

import { Button } from "#components/button";
import { cn } from "#lib/utils";

let lastCopyAnnouncement = "";

function legacyCopy(value: string) {
  const previousFocus =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.readOnly = true;
  textarea.tabIndex = -1;
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.cssText =
    "position:fixed;inset-block-start:0;opacity:0;font-size:16px";
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } finally {
    textarea.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Continue with the fallback when Clipboard API permission is unavailable.
    }
  }

  if (!legacyCopy(value)) throw new Error("Copy command failed");
}

function CopyButton({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const resetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  React.useEffect(
    () => () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    },
    [],
  );

  function announce(message: string) {
    const next =
      message === lastCopyAnnouncement ? `${message}\u00A0` : message;
    lastCopyAnnouncement = next;
    setAnnouncement(next);
  }

  async function handleCopy() {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    try {
      await copyText(value);
      setCopied(true);
      announce(`${label}已复制`);
      toast.success(`${label}已复制`);
      resetTimerRef.current = setTimeout(() => {
        setCopied(false);
        setAnnouncement("");
      }, 1500);
    } catch {
      setCopied(false);
      announce("复制失败");
      toast.error("复制失败，请长按号码复制");
      resetTimerRef.current = setTimeout(() => setAnnouncement(""), 1500);
    }
  }

  return (
    <span className="inline-flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={cn(
          "relative min-h-6 min-w-6 size-6 text-muted-foreground after:absolute after:-inset-2.5 md:after:inset-0",
          className,
        )}
        aria-label={`复制${label}`}
        data-copied={copied ? "" : undefined}
        onClick={handleCopy}
      >
        <span className="relative size-4" aria-hidden="true">
          <RiFileCopyLine
            aria-hidden="true"
            className={cn(
              "absolute inset-0 size-4 transition-[opacity,transform] duration-200 motion-reduce:transition-none",
              copied ? "scale-75 opacity-0" : "scale-100 opacity-100",
            )}
          />
          <RiCheckLine
            aria-hidden="true"
            className={cn(
              "absolute inset-0 size-4 text-primary transition-[opacity,transform] duration-200 motion-reduce:transition-none",
              copied ? "scale-100 opacity-100" : "scale-75 opacity-0",
            )}
          />
        </span>
      </Button>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </span>
  );
}

export { CopyButton };
