import { getImageProps } from "next/image";

import { isLocalImage } from "@/lib/image-src";

/** Mobil ve masaüstü için ayrı görsel; tarayıcı yalnızca uygun olanı indirir. */
export function HeroImage({
  desktop,
  mobile,
}: {
  desktop: string;
  mobile?: string;
}) {
  const imageProps = (src: string) =>
    getImageProps({
      src,
      alt: "",
      fill: true,
      sizes: "100vw",
      // "eager" olursa React, img'yi picture'a eklemeden masaüstü görselini de indirtir.
      loading: "lazy",
      fetchPriority: "high",
      unoptimized: !isLocalImage(src),
    }).props;

  const desktopProps = imageProps(desktop);
  const mobileProps = mobile ? imageProps(mobile) : null;

  return (
    <div aria-hidden="true" className="absolute inset-0">
      <picture>
        {mobileProps ? (
          <source
            media="(max-width: 767px)"
            srcSet={mobileProps.srcSet ?? mobileProps.src}
            sizes="100vw"
          />
        ) : null}
        <img {...desktopProps} alt="" className="object-cover" />
      </picture>
      <div className="site-hero-shade absolute inset-0" />
    </div>
  );
}
