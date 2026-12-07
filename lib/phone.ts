const SEPARATORS = /[\s().-]/g;

/**
 * Türkiye cep numarasını E.164'e çevirir.
 * Yalnızca 5 ile başlayan 10 haneli numaralar kabul edilir.
 */
export function normalizeTrMobile(input: string): string | null {
  let digits = input.trim().replace(SEPARATORS, "");
  if (!digits) return null;
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (!/^\d+$/.test(digits)) return null;

  let national: string;
  if (digits.startsWith("90") && digits.length === 12) {
    national = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 11) {
    national = digits.slice(1);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }

  if (!/^5\d{9}$/.test(national)) return null;
  return `+90${national}`;
}

export function formatTrMobile(input: string): string {
  const normalized = normalizeTrMobile(input);
  if (!normalized) return input.trim();

  const national = normalized.slice(3);
  return `0${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6, 8)} ${national.slice(8)}`;
}

export function toTelHref(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  return `tel:+${digits}`;
}

export function toWhatsAppHref(phone: string, message: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
