"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { selectPanelShop } from "@/app/panel/actions";
import { cn } from "@/lib/utils";

export type SwitcherShop = { id: string; name: string };

/** Birden fazla dükkânı olan kullanıcı için. Seçim sunucuda doğrulanıp çerezde tutulur. */
export function ShopSwitcher({
  shops,
  currentId,
  id,
  className,
}: {
  shops: SwitcherShop[];
  currentId: string;
  id: string;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();

  if (shops.length < 2) return null;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
        Dükkân
      </label>
      <select
        id={id}
        value={currentId}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value;
          startTransition(async () => {
            const result = await selectPanelShop(next);
            if (!result.ok) toast.error(result.message);
          });
        }}
        className="h-11 w-full rounded-lg border bg-background px-3 text-sm disabled:opacity-60"
      >
        {shops.map((shop) => (
          <option key={shop.id} value={shop.id}>
            {shop.name}
          </option>
        ))}
      </select>
    </div>
  );
}
