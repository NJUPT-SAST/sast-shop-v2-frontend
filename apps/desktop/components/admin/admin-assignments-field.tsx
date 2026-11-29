"use client";

import { useState } from "react";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";

type Assignment = {
  task_item_id: string;
  demand_item_id: string;
  distributed_quantity: number | null;
};

export function AdminAssignmentsField({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [clearedRows, setClearedRows] = useState<Record<number, boolean>>({});
  let rows: Assignment[] = [];
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    if (Array.isArray(parsed)) rows = parsed;
  } catch {
    /* A new restoration draft starts with no rows. */
  }
  function update(index: number, patch: Partial<Assignment>) {
    onChange(
      JSON.stringify(
        rows.map((row, position) =>
          position === index ? { ...row, ...patch } : row,
        ),
      ),
    );
  }
  function clearFlag(index: number, cleared: boolean) {
    setClearedRows((current) => {
      if (Boolean(current[index]) === cleared) return current;
      const next = { ...current };
      if (cleared) next[index] = true;
      else delete next[index];
      return next;
    });
  }
  function removeRow(index: number) {
    setClearedRows((current) => {
      const next: Record<number, boolean> = {};
      for (const [key, flag] of Object.entries(current)) {
        const position = Number(key);
        if (position < index) next[position] = flag;
        else if (position > index) next[position - 1] = flag;
      }
      return next;
    });
    onChange(JSON.stringify(rows.filter((_, position) => position !== index)));
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        按原始凭据逐行补录采购商品与买家需求的对应关系；请从关联交易核对编号。
      </p>
      {rows.map((row, index) => (
        <div key={index} className="space-y-3 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              对应关系 #{index + 1}
            </span>
            <Button
              type="button"
              variant="destructive-text"
              size="xs"
              disabled={disabled}
              onClick={() => removeRow(index)}
            >
              移除
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">
                采购商品 ID
              </span>
              <Input
                required
                disabled={disabled}
                className="font-mono tabular-nums"
                value={row.task_item_id}
                inputMode="numeric"
                pattern="[1-9][0-9]*"
                onChange={(event) =>
                  update(index, { task_item_id: event.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">
                买家需求行 ID
              </span>
              <Input
                required
                disabled={disabled}
                className="font-mono tabular-nums"
                value={row.demand_item_id}
                inputMode="numeric"
                pattern="[1-9][0-9]*"
                onChange={(event) =>
                  update(index, { demand_item_id: event.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">
                已分发数量
              </span>
              <Input
                required={row.distributed_quantity !== null}
                disabled={disabled || row.distributed_quantity === null}
                className="font-mono tabular-nums"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                value={
                  row.distributed_quantity === null || clearedRows[index]
                    ? ""
                    : row.distributed_quantity
                }
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  if (raw === "") {
                    clearFlag(index, true);
                    update(index, { distributed_quantity: 0 });
                    return;
                  }
                  if (!/^\d+$/.test(raw)) return;
                  clearFlag(index, false);
                  update(index, {
                    distributed_quantity: Math.trunc(Number(raw)),
                  });
                }}
              />
            </label>
            <label className="flex h-9 cursor-pointer items-center gap-2 self-end text-sm">
              <Checkbox
                disabled={disabled}
                checked={row.distributed_quantity === null}
                onCheckedChange={(checked) => {
                  clearFlag(index, false);
                  update(index, { distributed_quantity: checked ? null : 0 });
                }}
              />
              <span>该项未采购</span>
            </label>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() =>
          onChange(
            JSON.stringify([
              ...rows,
              { task_item_id: "", demand_item_id: "", distributed_quantity: 0 },
            ]),
          )
        }
      >
        添加对应关系
      </Button>
    </div>
  );
}
