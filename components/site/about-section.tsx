"use client";

import { useState } from "react";

import { MarkdownText } from "@/components/site/markdown";
import { Section, SectionHeading } from "@/components/site/section";
import { cn } from "@/lib/utils";

export function AboutSection({
  title,
  short,
  full,
  highlight,
}: {
  title: string;
  short: string;
  full: string;
  highlight?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Section id="hikayemiz">
      <SectionHeading eyebrow="HİKAYEMİZ" title={title} />
      <div
        className={cn(
          "mt-10 grid gap-12",
          highlight && "md:grid-cols-2 md:gap-16 lg:gap-24",
        )}
      >
        <div>
          <MarkdownText text={short} className="flex max-w-3xl flex-col gap-4" />
          {open ? (
            <MarkdownText text={full} className="mt-6 flex max-w-3xl flex-col gap-4" />
          ) : null}
          <button
            type="button"
            aria-expanded={open}
            className="mt-8 text-sm text-(--site-brand) underline underline-offset-4 transition-colors hover:text-(--site-brand-soft)"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Hikayeyi kapat" : "Hikayemizin tamamını okuyun"}
          </button>
        </div>
        {highlight ? (
          <p className="site-display self-start border-l border-(--site-brand) pl-6 text-2xl leading-snug italic md:pl-10 md:text-3xl lg:text-4xl">
            {highlight}
          </p>
        ) : null}
      </div>
    </Section>
  );
}
