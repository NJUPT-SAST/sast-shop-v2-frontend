"use client";

import { useState } from "react";
import {
  RiArrowRightSLine,
  RiQuestionLine,
  RiRunLine,
  RiShoppingBag3Line,
} from "@remixicon/react";
import { Button } from "./button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "./responsive-dialog";
import { cn } from "../lib/utils";

const FLOW_STEPS = [
  { step: "1", title: "选店提需求" },
  { step: "2", title: "团长接单采购" },
  { step: "3", title: "到货分发" },
  { step: "4", title: "按实价结算" },
] as const;

export function ErrandFlowGuide({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div
        className={cn(
          "flex flex-col gap-2.5 rounded-2xl border border-border/60 bg-card/85 px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:gap-3.5 sm:py-2.5",
          className,
        )}
      >
        <div className="flex shrink-0 items-center gap-1 sm:border-r sm:border-border/70 sm:pr-3">
          <span className="text-xs font-medium text-muted-foreground">
            拼团流程
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="relative size-6 rounded-full text-muted-foreground hover:text-foreground after:absolute after:-inset-2.5 md:after:inset-0"
            aria-label="查看拼团跑腿流程说明"
            title="流程说明"
            onClick={() => setOpen(true)}
          >
            <RiQuestionLine className="size-3.5" aria-hidden="true" />
          </Button>
        </div>

        <ol
          aria-label="拼团跑腿流程"
          className="grid w-full min-w-0 grid-cols-4 items-start sm:flex sm:w-auto sm:flex-1 sm:flex-wrap sm:items-center sm:gap-y-1.5"
        >
          {FLOW_STEPS.map((item, index) => (
            <li
              key={item.step}
              className="relative flex min-w-0 flex-col items-center px-0.5 text-center sm:flex-row sm:items-center sm:gap-1.5 sm:px-0 sm:text-left"
            >
              {index < FLOW_STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.5 left-[calc(50%+14px)] right-[calc(-50%+14px)] h-px bg-border sm:hidden"
                />
              ) : null}
              <span
                aria-hidden="true"
                className="relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold tabular-nums text-primary ring-1 ring-primary/15"
              >
                {item.step}
              </span>
              <span className="mt-1.5 w-full truncate text-[11px] font-medium leading-4 text-foreground sm:mt-0 sm:w-auto sm:text-xs">
                {item.title}
              </span>
              {index < FLOW_STEPS.length - 1 ? (
                <RiArrowRightSLine
                  aria-hidden="true"
                  className="hidden size-4 shrink-0 text-muted-foreground/70 sm:mx-0.5 sm:block"
                />
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent className="md:flex md:max-h-[85dvh] md:max-w-lg md:flex-col md:overflow-hidden">
          <ResponsiveDialogHeader className="shrink-0">
            <ResponsiveDialogTitle>拼团跑腿流程</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              下单标价仅供参考，最终金额以团长实际采购单价和分发数量为准
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>

          <div
            data-vaul-no-drag
            className="app-scrollbar grid min-h-0 flex-1 gap-3 overflow-y-auto px-4 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-0 md:pb-0"
          >
            <div className="rounded-lg border bg-secondary/40 p-3.5">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <RiShoppingBag3Line
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                <span>参与者（发起拼单）</span>
              </div>
              <ol className="mt-2.5 grid gap-1.5 pl-5 text-sm text-muted-foreground list-decimal">
                <li>选择店铺，加入所需商品并填写每件跑腿费与期望送达时间</li>
                <li>未接单前可在订单详情中随时修改或撤回需求</li>
                <li>团长接单采购并分发到货后，按实际采购价确认并完成支付</li>
              </ol>
            </div>

            <div className="rounded-lg border bg-secondary/40 p-3.5">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <RiRunLine
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                <span>团长（跑腿大厅接单）</span>
              </div>
              <ol className="mt-2.5 grid gap-1.5 pl-5 text-sm text-muted-foreground list-decimal">
                <li>进入跑腿大厅，按店铺批量勾选同学需求一键接单</li>
                <li>线下采购时录入实际购得数量与单价，完成后进入分发</li>
                <li>按参与人分配商品数量，确认无误后发起收款并核对到账</li>
              </ol>
            </div>
          </div>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
