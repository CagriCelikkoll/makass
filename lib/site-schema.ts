import { z } from "zod";

import { isLocalImage } from "@/lib/image-src";

const text = z.string().trim().min(1);
const hex = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/);

/** Tam http(s) adresi ya da "/" ile başlayan site içi yol. */
export const imageSrcSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      isLocalImage(value) || (/^https?:\/\//i.test(value) && URL.canParse(value)),
  );

export function parseImageSrc(value: unknown): string | null {
  const parsed = imageSrcSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export const heroSchema = z.object({
  eyebrow: text,
  titleLine1: text,
  titleLine2: text,
  subtitle: text,
  imageUrl: imageSrcSchema.optional(),
  imageUrlMobile: imageSrcSchema.optional(),
});

export const statsSchema = z
  .array(z.object({ value: text, label: text }))
  .min(1);

export const aboutSchema = z.object({
  title: text,
  short: text,
  full: text,
  highlight: text.optional(),
});

export const hygieneSchema = z.object({
  title: text,
  items: z.array(text).min(1),
});

export const vipSchema = z.object({
  title: text,
  intro: text.optional(),
  items: z.array(z.object({ title: text, text: text })).min(1),
});

export const contactSchema = z.object({
  phone: text,
  whatsapp: text,
  instagramUrl: z.string().trim().url().optional(),
  address: text.optional().nullable(),
  mapsUrl: z.string().trim().url().optional().nullable(),
});

export const closingSchema = z.object({
  quote: text.optional(),
  ctaTitle: text,
  ctaText: text,
});

/** Logo ve ikonlar. Verilmeyenlerin yerine harf monogramı ve MakaSs ikonu kullanılır. */
export const brandSchema = z.object({
  logoUrl: imageSrcSchema.optional(),
  markUrl: imageSrcSchema.optional(),
  iconUrl: imageSrcSchema.optional(),
  appleIconUrl: imageSrcSchema.optional(),
});

export const themeSchema = z.object({
  bg: hex,
  surface: hex,
  border: hex,
  text: hex,
  muted: hex,
  brand: hex,
  brandForeground: hex,
  brandSoft: hex,
});

export const DEFAULT_THEME = {
  bg: "#0A0F18",
  surface: "#111A2B",
  border: "#1E2A40",
  text: "#EEE6D8",
  muted: "#9AA3B2",
  brand: "#C6A15B",
  brandForeground: "#0A0F18",
  brandSoft: "#E3C98F",
} as const;

export type SiteTheme = z.infer<typeof themeSchema>;
export type SiteHero = z.infer<typeof heroSchema>;
export type SiteStats = z.infer<typeof statsSchema>;
export type SiteAbout = z.infer<typeof aboutSchema>;
export type SiteHygiene = z.infer<typeof hygieneSchema>;
export type SiteVip = z.infer<typeof vipSchema>;
export type SiteContact = z.infer<typeof contactSchema>;
export type SiteClosing = z.infer<typeof closingSchema>;
export type SiteBrand = z.infer<typeof brandSchema>;

export type SiteContent = {
  hero: SiteHero | null;
  stats: SiteStats | null;
  about: SiteAbout | null;
  hygiene: SiteHygiene | null;
  vip: SiteVip | null;
  contact: SiteContact | null;
  closing: SiteClosing | null;
  brand: SiteBrand | null;
};

function section<T>(schema: z.ZodType<T>, value: unknown): T | null {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseTheme(value: unknown): SiteTheme {
  const parsed = themeSchema.safeParse(value);
  return parsed.success ? parsed.data : { ...DEFAULT_THEME };
}

export function parseSiteContent(value: unknown): SiteContent {
  const bag =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  return {
    hero: section(heroSchema, bag.hero),
    stats: section(statsSchema, bag.stats),
    about: section(aboutSchema, bag.about),
    hygiene: section(hygieneSchema, bag.hygiene),
    vip: section(vipSchema, bag.vip),
    contact: section(contactSchema, bag.contact),
    closing: section(closingSchema, bag.closing),
    brand: section(brandSchema, bag.brand),
  };
}
