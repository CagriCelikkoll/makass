import type { Metadata } from "next";

import type { SiteBrand } from "@/lib/site-schema";

/** Dükkânın kendi ikonları; yoksa boş döner ve kök düzendeki MakaSs ikonu kalır. */
export function brandIcons(
  brand: SiteBrand | null | undefined,
): Pick<Metadata, "icons"> {
  if (!brand?.iconUrl && !brand?.appleIconUrl) return {};
  return {
    icons: {
      icon: brand.iconUrl ?? "/favicon.ico",
      apple: brand.appleIconUrl,
    },
  };
}
