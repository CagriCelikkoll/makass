export const RESERVED_SLUGS = [
  "panel",
  "giris",
  "kvkk",
  "api",
  "admin",
  "kayit",
  "_next",
] as const;

export function isReservedSlug(slug: string): boolean {
  return (RESERVED_SLUGS as readonly string[]).includes(slug.toLowerCase());
}
