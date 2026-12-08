import type { ReactNode } from "react";

import { Reveal } from "@/components/site/reveal";
import { cn } from "@/lib/utils";

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-4 text-xs font-medium tracking-[0.24em] text-(--site-brand) uppercase">
      <span aria-hidden="true" className="h-px w-8 shrink-0 bg-(--site-brand)" />
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="site-display text-4xl leading-tight md:text-5xl">{title}</h2>
    </div>
  );
}

export function Section({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="site-section">
      <Reveal className={cn("mx-auto w-full max-w-6xl px-5", className)}>
        {children}
      </Reveal>
    </section>
  );
}
