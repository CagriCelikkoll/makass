import Image from "next/image";

import { isLocalImage } from "@/lib/image-src";
import { cn } from "@/lib/utils";

/** Yazısız logo işareti; dükkânın işareti yoksa adının ilk harfi. Yanında dükkân adı yazar. */
export function ShopMark({ name, markUrl }: { name: string; markUrl?: string }) {
  if (markUrl) {
    return (
      <Image
        src={markUrl}
        alt=""
        width={52}
        height={36}
        loading="eager"
        unoptimized={!isLocalImage(markUrl)}
        className="h-8 w-auto max-w-20 sm:h-9 shrink-0 object-contain"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="site-display grid size-10 shrink-0 place-items-center rounded-full border border-(--site-brand) text-base text-(--site-brand)"
    >
      {name.trim().charAt(0).toLocaleUpperCase("tr") || "M"}
    </span>
  );
}

/** Tam logo. Genişlik className ile verilir, yükseklik görselin oranından gelir. */
export function ShopLogo({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      width={220}
      height={171}
      unoptimized={!isLocalImage(src)}
      className={cn("h-auto", className)}
    />
  );
}
