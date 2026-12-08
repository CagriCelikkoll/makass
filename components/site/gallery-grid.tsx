"use client";

import Image from "next/image";
import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import type { GalleryItem } from "@/lib/public-shop";

function youtubeId(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") {
      return parsed.pathname.split("/").filter(Boolean)[0] ?? null;
    }
    if (parsed.hostname.includes("youtube.com")) {
      const watch = parsed.searchParams.get("v");
      if (watch) return watch;
      const parts = parsed.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => part === "embed" || part === "shorts");
      if (marker >= 0) return parts[marker + 1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

function instagramEmbed(url: string) {
  const match = url.match(/instagram\.com\/(p|reel|tv)\/([^/?#]+)/);
  if (!match) return null;
  return `https://www.instagram.com/${match[1]}/${match[2]}/embed`;
}

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  const [active, setActive] = useState<GalleryItem | null>(null);
  const [embed, setEmbed] = useState<string | null>(null);

  function open(item: GalleryItem) {
    if (item.kind === "image") {
      setEmbed(null);
      setActive(item);
      return;
    }
    const src =
      item.kind === "youtube"
        ? youtubeId(item.url)
          ? `https://www.youtube-nocookie.com/embed/${youtubeId(item.url)}`
          : null
        : instagramEmbed(item.url);
    setEmbed(src);
    setActive(item);
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {items.map((item) => {
          const thumb =
            item.kind === "youtube" && youtubeId(item.url)
              ? `https://i.ytimg.com/vi/${youtubeId(item.url)}/hqdefault.jpg`
              : item.kind === "image"
                ? item.url
                : null;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => open(item)}
              className="relative aspect-square overflow-hidden rounded-[6px] text-left"
              style={{ background: "var(--site-surface)", border: "1px solid var(--site-border)" }}
            >
              {thumb ? (
                <Image
                  src={thumb}
                  alt={item.caption ?? ""}
                  fill
                  unoptimized
                  className="object-cover"
                  sizes="(max-width: 768px) 50vw, 33vw"
                />
              ) : (
                <span className="grid h-full place-items-center px-3 text-sm" style={{ color: "var(--site-muted)" }}>
                  {item.kind === "instagram" ? "Instagram" : "Video"}
                </span>
              )}
              {item.kind !== "image" ? (
                <span className="absolute inset-0 grid place-items-center bg-[color-mix(in_srgb,var(--site-bg)_45%,transparent)] text-sm">
                  ▶
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <Dialog open={active !== null} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-w-3xl overflow-hidden p-0">
          <DialogTitle className="sr-only">{active?.caption ?? "Galeri"}</DialogTitle>
          {active?.kind === "image" ? (
            <Image
              src={active.url}
              alt={active.caption ?? ""}
              width={1200}
              height={900}
              unoptimized
              className="h-auto w-full"
            />
          ) : null}
          {active && active.kind !== "image" && embed ? (
            <iframe
              title={active.caption ?? active.kind}
              src={embed}
              className="aspect-video w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : null}
          {active && active.kind !== "image" && !embed ? (
            <a href={active.url} className="block p-6 underline">
              {active.url}
            </a>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
