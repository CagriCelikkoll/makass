"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";

export const HALF_HOUR_TIMES = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2);
  const minutes = index % 2 === 0 ? "00" : "30";
  return `${String(hours).padStart(2, "0")}:${minutes}`;
});

function optionsFor(value: string) {
  const clock = value.slice(0, 5);
  if (clock && !HALF_HOUR_TIMES.includes(clock)) {
    return [clock, ...HALF_HOUR_TIMES].sort();
  }
  return HALF_HOUR_TIMES;
}

export function TimeSelect({
  value,
  onChange,
  allowEmpty = false,
  emptyLabel = "Yok",
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  "aria-label"?: string;
}) {
  const current = value ? value.slice(0, 5) : "";
  const options = optionsFor(current);

  return (
    <Select
      value={current || (allowEmpty ? "none" : null)}
      onValueChange={(next) => onChange(!next || next === "none" ? "" : next)}
    >
      <SelectTrigger className="h-12 w-full" aria-label={ariaLabel}>
        <span className="flex flex-1 text-left">
          {current || (allowEmpty ? emptyLabel : "Saat")}
        </span>
      </SelectTrigger>
      <SelectContent className="max-h-64">
        {allowEmpty ? <SelectItem value="none">{emptyLabel}</SelectItem> : null}
        {options.map((time) => (
          <SelectItem key={time} value={time}>
            {time}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
