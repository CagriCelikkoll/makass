/**
 * Yeniden bağlanmanın işe yaramadığı kapanışlar (baileys.wiki/production → Reconnect by status code).
 * forget: oturum anahtarları artık geçersizdir, silinir ve yeniden QR gerekir.
 */
export type StopReason = {
  code: "QR_EXPIRED" | "LOGGED_OUT" | "FORBIDDEN" | "REPLACED" | "PAIRING_FAILED";
  forget: boolean;
};

export function stopReason(statusCode: number | undefined, isLoggedIn: boolean): StopReason {
  if (statusCode === 403 || statusCode === 411) return { code: "FORBIDDEN", forget: !isLoggedIn };
  if (!isLoggedIn) {
    return { code: statusCode === 408 ? "QR_EXPIRED" : "PAIRING_FAILED", forget: true };
  }
  if (statusCode === 440) return { code: "REPLACED", forget: false };
  return { code: "LOGGED_OUT", forget: true };
}
