"use client";

import { useState } from "react";

import { MarkdownText } from "@/components/site/markdown";

export function AboutSection({
  title,
  short,
  full,
}: {
  title: string;
  short: string;
  full: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section id="hikayemiz" className="scroll-mt-24 mx-auto w-full max-w-6xl px-4 py-16">
      <h2
        className="text-3xl"
        style={{ fontFamily: "var(--font-site-display), serif" }}
      >
        {title}
      </h2>
      <MarkdownText text={short} className="mt-6 flex max-w-3xl flex-col gap-4" />
      {open ? (
        <MarkdownText text={full} className="mt-6 flex max-w-3xl flex-col gap-4" />
      ) : null}
      <button
        type="button"
        className="mt-6 text-sm underline underline-offset-4"
        style={{ color: "var(--site-brand)" }}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Hikayeyi kapat" : "Hikayemizin tamamını okuyun"}
      </button>
    </section>
  );
}
