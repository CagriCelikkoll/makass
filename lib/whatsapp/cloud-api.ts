import type {
  FailureKind,
  SendResult,
  TemplateMessage,
  TemplateProvider,
} from "@/lib/whatsapp/provider";

const GRAPH_API_VERSION = "v27.0";
const TIMEOUT_MS = 15_000;

export type CloudApiConfig = { accessToken: string; phoneNumberId: string };

/** Meta, parametrede satır sonu, sekme ve art arda boşluk kabul etmez. */
function parameterText(value: string): string {
  return value.replace(/\s+/g, " ").trim() || "-";
}

export function buildTemplatePayload(message: TemplateMessage) {
  const positional = message.variables.every((variable) => /^\d+$/.test(variable.name));
  const variables = positional
    ? [...message.variables].sort((a, b) => Number(a.name) - Number(b.name))
    : message.variables;
  const parameters = variables.map((variable) => ({
    type: "text",
    ...(positional ? {} : { parameter_name: variable.name }),
    text: parameterText(message.values[variable.field]),
  }));

  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: message.to,
    type: "template",
    template: {
      name: message.templateName,
      language: { code: message.language },
      ...(parameters.length > 0 ? { components: [{ type: "body", parameters }] } : {}),
    },
  };
}

const RATE_CODES = new Set([4, 80007, 130429, 131048]);
const ACCOUNT_CODES = new Set([0, 3, 10, 190, 368, 131005, 131031, 131042, 131057, 133010]);
const TRANSIENT_CODES = new Set([1, 2, 131000, 131016, 133004]);

/** Kodlar: developers.facebook.com → WhatsApp error codes. */
export function classifyError(code: number, httpStatus: number): FailureKind {
  if (RATE_CODES.has(code)) return "rate";
  if (ACCOUNT_CODES.has(code) || (code >= 200 && code <= 299)) return "account";
  // 100 (geçersiz istek) çoğunlukla dükkânın girdiği şablon, dil ya da değişkenden gelir; diğer dükkânları durdurmaz.
  if (code === 100 || code === 131063 || (code >= 132000 && code <= 132999)) return "template";
  if (TRANSIENT_CODES.has(code)) return "transient";
  if (httpStatus === 401 || httpStatus === 403) return "account";
  return "recipient";
}

export function createCloudApiProvider(
  config: CloudApiConfig,
  fetcher: typeof fetch = fetch,
): TemplateProvider {
  return {
    async send(message): Promise<SendResult> {
      let response: Response;
      let body: unknown;
      try {
        response = await fetcher(
          `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.phoneNumberId}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${config.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(buildTemplatePayload(message)),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          },
        );
        body = await response.json();
      } catch {
        return { status: "unknown", code: "NO_RESPONSE", message: "WhatsApp sunucusundan yanıt alınamadı." };
      }

      const { error, messages } = (body ?? {}) as {
        error?: { code?: number; message?: string; error_data?: { details?: string } };
        messages?: { id?: string }[];
      };
      if (error && typeof error.code === "number") {
        return {
          status: "failed",
          kind: classifyError(error.code, response.status),
          code: String(error.code),
          message: error.error_data?.details ?? error.message ?? "Bilinmeyen hata",
        };
      }
      if (response.ok && messages?.length) {
        return { status: "sent", messageId: messages[0].id ?? null };
      }
      return {
        status: "unknown",
        code: `HTTP_${response.status}`,
        message: "WhatsApp sunucusundan beklenmeyen yanıt geldi.",
      };
    },
  };
}
