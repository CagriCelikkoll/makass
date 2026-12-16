import { describe, expect, it, vi } from "vitest";

import {
  buildTemplatePayload,
  classifyError,
  createCloudApiProvider,
} from "@/lib/whatsapp/cloud-api";
import type { TemplateMessage } from "@/lib/whatsapp/provider";

const message: TemplateMessage = {
  to: "+905551110001",
  templateName: "randevu_hatirlatma",
  language: "tr",
  variables: [
    { name: "2", field: "saat" },
    { name: "1", field: "ad" },
  ],
  values: { ad: "Ali\n  Can", dukkan: "A", tarih: "17 Aralık", saat: "14:00", hizmet: "Saç" },
};

function providerWith(body: unknown, status = 200) {
  const fetcher = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const provider = createCloudApiProvider({ accessToken: "gizli", phoneNumberId: "123" }, fetcher);
  return { provider, fetcher };
}

describe("buildTemplatePayload", () => {
  it("sayılı değişkenleri sıraya koyar, satır sonunu temizler", () => {
    expect(buildTemplatePayload(message).template).toEqual({
      name: "randevu_hatirlatma",
      language: { code: "tr" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: "Ali Can" },
            { type: "text", text: "14:00" },
          ],
        },
      ],
    });
  });

  it("adlı değişkende parameter_name gönderir, değişken yoksa components göndermez", () => {
    const named = buildTemplatePayload({
      ...message,
      variables: [{ name: "musteri", field: "ad" }],
    });
    expect(named.template.components?.[0].parameters).toEqual([
      { type: "text", parameter_name: "musteri", text: "Ali Can" },
    ]);
    const plain = buildTemplatePayload({ ...message, variables: [] });
    expect(plain.template).not.toHaveProperty("components");
  });
});

describe("sendTemplate", () => {
  it("kabul edilen mesajın kimliğini döner", async () => {
    const { provider, fetcher } = providerWith({ messages: [{ id: "wamid.1" }] });
    expect(await provider.sendTemplate(message)).toEqual({ status: "sent", messageId: "wamid.1" });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toMatch(/^https:\/\/graph\.facebook\.com\/v\d+\.0\/123\/messages$/);
    expect(init?.headers).toMatchObject({ Authorization: "Bearer gizli" });
  });

  it("Meta hatasını sınıflandırır", async () => {
    const { provider } = providerWith({ error: { code: 190, message: "expired" } }, 401);
    expect(await provider.sendTemplate(message)).toEqual({
      status: "failed",
      kind: "account",
      code: "190",
      message: "expired",
    });
  });

  it("yanıt gelmezse ya da anlaşılmazsa belirsiz sayar", async () => {
    const broken = createCloudApiProvider({ accessToken: "x", phoneNumberId: "1" }, async () => {
      throw new TypeError("network");
    });
    expect((await broken.sendTemplate(message)).status).toBe("unknown");
    expect((await providerWith({}, 502).provider.sendTemplate(message)).status).toBe("unknown");
  });
});

it("hata kodları doğru türe ayrılır", () => {
  expect(classifyError(130429, 429)).toBe("rate");
  expect(classifyError(131042, 400)).toBe("account");
  expect(classifyError(132001, 404)).toBe("template");
  expect(classifyError(100, 400)).toBe("template");
  expect(classifyError(131000, 500)).toBe("transient");
  expect(classifyError(131026, 400)).toBe("recipient");
});
