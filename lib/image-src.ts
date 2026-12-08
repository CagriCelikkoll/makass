/** "/" ile başlayan site içi yol ("//alan-adi" değil). */
export function isLocalImage(src: string): boolean {
  return /^\/(?![/\\])/.test(src);
}
