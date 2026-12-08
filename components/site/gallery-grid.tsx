"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";

import type { GalleryItem } from "@/lib/public-shop";
import { isLocalImage } from "@/lib/image-src";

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
  // Tema değişkenleri pencereye de geçsin diye portal site içinde açılır.
  const portalRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [active, setActive] = useState<GalleryItem | null>(null);
  const [embed, setEmbed] = useState<string | null>(null);

  function open(item: GalleryItem) {
    setVisible(true);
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
        {items.map((item, index) => {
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
              aria-label={item.caption || `Galeri ${index + 1}`}
              onClick={() => open(item)}
              className="group relative aspect-[3/4] overflow-hidden rounded-[6px] text-left"
              style={{ background: "var(--site-surface)", border: "1px solid var(--site-border)" }}
            >
              {thumb ? (
                <Image
                  src={thumb}
                  alt={item.caption ?? ""}
                  fill
                  unoptimized={!isLocalImage(thumb)}
                  className="object-cover transition-opacity group-hover:opacity-85"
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
      <div ref={portalRef} />
      <Dialog.Root open={visible} onOpenChange={setVisible}>
        <Dialog.Portal container={portalRef}>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-[color-mix(in_srgb,var(--site-bg)_92%,transparent)] duration-150 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0" />
          <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[6px] border border-(--site-border) bg-(--site-surface) outline-none">
            <Dialog.Title className="sr-only">{active?.caption || "Galeri"}</Dialog.Title>
            {active?.kind === "image" ? (
              <Image
                src={active.url}
                alt={active.caption ?? ""}
                width={1200}
                height={1600}
                unoptimized
                className="h-auto max-h-[90dvh] w-auto max-w-[92vw]"
              />
            ) : null}
            {active && active.kind !== "image" && embed ? (
              <iframe
                title={active.caption ?? active.kind}
                src={embed}
                className="aspect-video w-[min(92vw,56rem)]"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : null}
            {active && active.kind !== "image" && !embed ? (
              <a href={active.url} className="block max-w-[92vw] p-6 pr-16 break-all underline">
                {active.url}
              </a>
            ) : null}
            <Dialog.Close
              aria-label="Kapat"
              className="absolute top-3 right-3 grid size-10 place-items-center rounded-[4px] border border-(--site-brand) bg-(--site-bg) text-(--site-brand) transition-colors hover:text-(--site-brand-soft)"
            >
              <X aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
