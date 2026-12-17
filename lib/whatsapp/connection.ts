/** Baileys bağlantısının panelde gösterilen hâli. Durumu worker/ yazar (0010 whatsapp_connections). */

export const BAILEYS_DAILY_MAX = 50;
export const CLOUD_DAILY_MAX = 200;

export type WhatsAppConnectionRow = {
  desired: "connected" | "paused" | "removed";
  status: "disconnected" | "connecting" | "pairing" | "connected" | "reconnecting" | "stopped";
  phone: string | null;
  reason: string | null;
  requested_at: string;
  lease_until: string | null;
};

export type ConnectionState = WhatsAppConnectionRow["status"] | "removing" | "service-down";

export type ConnectionView = {
  state: ConnectionState;
  phone: string | null;
  /** Otomatik gönderimi durduran sorun; bağlıyken null. */
  problem: string | null;
};

/** Servis beş saniyede bir bakar; bu süre içinde almadıysa çalışmıyordur. */
const SERVICE_GRACE_MS = 30_000;

const STOP_REASONS: Record<string, string> = {
  QR_EXPIRED: "QR kodun süresi doldu. Yeniden bağlanın.",
  PAIRING_FAILED: "Numara bağlanamadı. Yeniden deneyin.",
  LOGGED_OUT: "WhatsApp bu bağlantıyı kapattı. Numarayı QR ile yeniden bağlayın.",
  FORBIDDEN:
    "WhatsApp bu numaranın bağlantısını reddetti; numara kısıtlanmış ya da kapatılmış olabilir. Telefondaki WhatsApp'ı kontrol edin.",
  REPLACED: "Aynı bağlantı başka bir yerde açıldı. Yeniden bağlanın.",
  SESSION_UNREADABLE: "Kayıtlı bağlantı okunamadı. Bağlantıyı kaldırıp yeniden bağlayın.",
};

export function connectionView(row: WhatsAppConnectionRow | null, now: Date): ConnectionView {
  const disconnected: ConnectionView = {
    state: "disconnected",
    phone: null,
    problem: "WhatsApp numarası bağlı değil.",
  };
  if (!row) return disconnected;

  const active =
    row.desired === "connected" || (row.desired === "removed" && row.status !== "disconnected");
  const leased = row.lease_until !== null && Date.parse(row.lease_until) > now.getTime();
  if (active && !leased && Date.parse(row.requested_at) < now.getTime() - SERVICE_GRACE_MS) {
    return {
      state: "service-down",
      phone: row.phone,
      problem: "WhatsApp gönderim servisi çalışmıyor.",
    };
  }
  if (row.desired === "removed") {
    return row.status === "disconnected"
      ? disconnected
      : { state: "removing", phone: row.phone, problem: "WhatsApp numarası kaldırılıyor." };
  }

  switch (row.status) {
    case "connected":
      return { state: "connected", phone: row.phone, problem: null };
    case "stopped":
      return {
        state: "stopped",
        phone: row.phone,
        problem: STOP_REASONS[row.reason ?? ""] ?? "WhatsApp bağlantısı durdu. Yeniden bağlanın.",
      };
    case "reconnecting":
      return {
        state: "reconnecting",
        phone: row.phone,
        problem: "WhatsApp bağlantısı koptu, yeniden bağlanılıyor.",
      };
    case "connecting":
    case "pairing":
      return { state: row.status, phone: row.phone, problem: "WhatsApp numarası henüz bağlanmadı." };
    default:
      return disconnected;
  }
}
