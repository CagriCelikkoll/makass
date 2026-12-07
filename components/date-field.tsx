"use client";

import { useState } from "react";
import { format } from "date-fns";
import { tr } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function formatTurkishDate(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) return "Tarih seçin";
  return format(new Date(year, month - 1, date), "d MMMM yyyy EEEE", {
    locale: tr,
  });
}

export function toCalendarDay(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) return undefined;
  return new Date(year, month - 1, date);
}

export function fromCalendarDay(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DateField({
  id,
  value,
  onChange,
  "aria-label": ariaLabel = "Tarih",
}: {
  id?: string;
  value: string;
  onChange: (day: string) => void;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = toCalendarDay(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        type="button"
        aria-label={ariaLabel}
        className="inline-flex h-12 w-full items-center rounded-lg border px-3 text-left text-sm"
      >
        {formatTurkishDate(value)}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={tr}
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected}
          onSelect={(date) => {
            if (!date) return;
            onChange(fromCalendarDay(date));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
