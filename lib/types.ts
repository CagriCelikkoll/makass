export type AppointmentStatus =
  | "confirmed"
  | "cancelled"
  | "completed"
  | "no_show";

export type AppointmentSource = "online" | "manual";

export type BookingErrorCode =
  | "SHOP_NOT_FOUND"
  | "SHOP_INACTIVE"
  | "SERVICE_INVALID"
  | "INVALID_NAME"
  | "INVALID_PHONE"
  | "INVALID_TIME"
  | "TOO_LATE"
  | "OUT_OF_WINDOW"
  | "OUTSIDE_HOURS"
  | "DUPLICATE_PHONE"
  | "SLOT_TAKEN";

export type Shop = {
  id: string;
  /** Geriye uyumluluk; yetki shop_members üyeliğinden gelir. */
  owner_id: string;
  slug: string;
  name: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  slot_step_minutes: number;
  booking_window_days: number;
  min_notice_minutes: number;
  /** Bitmiş randevunun kaç gün sonra silineceği; null = otomatik silme kapalı. */
  retention_days: number | null;
  is_active: boolean;
  created_at: string;
};

export type Service = {
  id: string;
  shop_id: string;
  name: string;
  duration_minutes: number;
  price: number | null;
  is_active: boolean;
  sort_order: number;
};

export type WorkingHours = {
  id: string;
  shop_id: string;
  /** 0 = Pazartesi … 6 = Pazar */
  weekday: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  break_start: string | null;
  break_end: string | null;
};

export type TimeOff = {
  id: string;
  shop_id: string;
  starts_at: string;
  ends_at: string;
  reason: string | null;
};

export type Appointment = {
  id: string;
  shop_id: string;
  service_id: string | null;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  note: string | null;
  created_at: string;
};

export type BusyRange = {
  starts_at: string;
  ends_at: string;
};

export type WhatsAppMode = "off" | "manual" | "auto";

/** Otomatik gönderimin yolu: baileys = dükkânın kendi numarası (worker/), cloud = WhatsApp Business Cloud API. */
export type WhatsAppProviderName = "baileys" | "cloud";

export type WhatsAppSettings = {
  shop_id: string;
  mode: WhatsAppMode;
  provider: WhatsAppProviderName;
  daily_limit: number;
  send_from: string;
  send_until: string;
  remind_before_minutes: number;
  /** Elle hatırlatmanın (wa.me) ve Baileys'in serbest metni. */
  manual_template: string;
  /** Cloud API'nin Meta onaylı şablonu. */
  template_name: string | null;
  template_language: string;
  template_variables: unknown;
  updated_at: string;
};

export type WhatsAppMessageStatus = "opened" | "sending" | "sent" | "failed" | "unknown";

export type ShopMemberRole = "owner" | "staff";

export type ShopMember = {
  shop_id: string;
  user_id: string;
  role: ShopMemberRole;
  created_at: string;
};
