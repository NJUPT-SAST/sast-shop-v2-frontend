"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  RiCheckboxCircleLine,
  RiInformationLine,
  RiErrorWarningLine,
  RiCloseCircleLine,
  RiLoaderLine,
} from "@remixicon/react";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="system"
      className="toaster group"
      icons={{
        success: <RiCheckboxCircleLine aria-hidden="true" className="size-4" />,
        info: <RiInformationLine aria-hidden="true" className="size-4" />,
        warning: <RiErrorWarningLine aria-hidden="true" className="size-4" />,
        error: <RiCloseCircleLine aria-hidden="true" className="size-4" />,
        loading: (
          <RiLoaderLine
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
