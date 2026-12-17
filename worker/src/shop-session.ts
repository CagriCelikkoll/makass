import makeWASocket, {
  Browsers,
  defaultReconnectPolicy,
  DisconnectReason,
  generateMessageIDV2,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  jidDecode,
  makeCacheableSignalKeyStore,
  type BinaryNode,
  type WASocket,
} from "baileys";
import type { Logger } from "pino";
import { toDataURL } from "qrcode";

import { loadAuthState, SessionUnreadableError } from "./auth-state";
import { createBaileysProvider, type TextSocket } from "./baileys-provider";
import type { ConnectionStatus, ShopDb } from "./db";
import { createSender, paceMs } from "./sender";
import type { SessionCipher } from "./session-cipher";
import { stopReason } from "./stop-reason";

const FIRST_QR_SECONDS = 60;
const NEXT_QR_SECONDS = 20;
const RETRY_MS = 30_000;

type Options = {
  shopId: string;
  db: ShopDb;
  cipher: SessionCipher;
  log: Logger;
  baileysLog: Logger;
};

const withTimeout = (work: Promise<unknown>, ms: number) =>
  Promise.race([work.catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms))]);

/** Bir dükkânın numarası: bağlantı, QR ve gönderim döngüsü. */
export class ShopSession {
  private readonly abort = new AbortController();
  private socket: WASocket | null = null;
  private connected = false;
  private status: { value: ConnectionStatus; phone: string | null } | null = null;
  private statusSaved = true;
  private statusQueue: Promise<void> = Promise.resolve();
  private sending: Promise<void> = Promise.resolve();
  private closing: Promise<void> | null = null;

  constructor(private readonly options: Options) {}

  private closed = false;
  private halting = false;

  /** Durdu ve son durumu yazıldı: ana döngü numarayı yeniden başlatabilir. */
  get finished() {
    return this.closed && !this.halting;
  }

  async start() {
    const { shopId, db, cipher, log, baileysLog } = this.options;
    try {
      const auth = await loadAuthState(shopId, db, cipher);
      if (this.abort.signal.aborted) return;
      const socket = this.createSocket(auth, baileysLog);
      this.socket = socket;

      const provider = createBaileysProvider(this.textSocket(socket));
      this.sending = this.sendLoop(createSender(db, provider));
      // Kapanış nedeni reconnect politikasında işlenir.
      socket.connect().catch(() => {});
    } catch (error) {
      if (error instanceof SessionUnreadableError) {
        log.error({ shopId }, "oturum çözülemedi: WHATSAPP_SESSION_KEY değişmiş olabilir");
        await db.setStatus("stopped", { reason: "SESSION_UNREADABLE" });
        await this.close();
        return;
      }
      log.error({ shopId, err: error }, "oturum açılamadı");
      await this.close();
    }
  }

  private createSocket(
    auth: Awaited<ReturnType<typeof loadAuthState>>,
    baileysLog: Logger,
  ): WASocket {
    const { shopId, db, log } = this.options;
    let qrShown = false;

    const socket = makeWASocket({
      auth: { creds: auth.creds, keys: makeCacheableSignalKeyStore(auth.keys, baileysLog) },
      logger: baileysLog,
      browser: Browsers.appropriate("Chrome"),
      autoConnect: false,
      // Telefona bildirim gelmeye devam eder; geçmiş sohbetler indirilmez.
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      shouldIgnoreJid: (jid) =>
        Boolean(isJidGroup(jid) || isJidBroadcast(jid) || isJidNewsletter(jid)),
      getMessage: async (key) => {
        if (!key.fromMe || !key.id) return undefined;
        const body = await db.messageBody(key.id).catch(() => null);
        return body ? { conversation: body } : undefined;
      },
      reconnect: (context) => {
        this.connected = false;
        const delay = defaultReconnectPolicy(context);
        if (this.closing) return false;
        log.info({ shopId, code: context.statusCode, delay }, "bağlantı kapandı");
        if (delay !== false) {
          this.report(
            context.statusCode === DisconnectReason.restartRequired ? "connecting" : "reconnecting",
          );
          return delay;
        }
        void this.halt(context.statusCode, context.isLoggedIn);
        return false;
      },
    });

    socket.ev.on("creds.update", (update) => {
      Object.assign(auth.creds, update);
      auth.saveCreds().catch((error) => {
        log.error({ shopId, err: error }, "oturum kaydedilemedi");
        // Kaydedilmeyen oturumla devam etmek bağlantıyı bozar.
        void this.close();
      });
    });

    socket.ev.on("connection.update", (update) => {
      if (update.qr) {
        const seconds = qrShown ? NEXT_QR_SECONDS : FIRST_QR_SECONDS;
        qrShown = true;
        this.status = null;
        toDataURL(update.qr, { margin: 2, width: 320 })
          .then((image) => db.setQr(image, seconds))
          .catch((error) => log.error({ shopId, err: error }, "QR yazılamadı"));
      }
      if (update.connection === "open") {
        this.connected = true;
        const user = auth.creds.me ? jidDecode(auth.creds.me.id)?.user : undefined;
        log.info({ shopId }, "bağlandı");
        this.report("connected", user ? `+${user}` : null);
      }
      if (update.reachoutTimeLock?.isActive) {
        log.warn({ shopId }, "WhatsApp numarayı kısıtladı");
        db.setFailure({
          kind: "account",
          code: "REACHOUT_TIMELOCK",
          message: "WhatsApp bu numaranın yeni kişilere mesaj göndermesini kısıtladı.",
        }).catch((error) => log.error({ shopId, err: error }, "arıza yazılamadı"));
      }
    });

    return socket;
  }

  private textSocket(socket: WASocket): TextSocket {
    return {
      isOpen: () => this.connected,
      async lookup(phone) {
        const results = await socket.onWhatsApp(phone);
        if (!results) return null;
        // WhatsApp kullanmayan numara sonuç listesinde yer almaz.
        const [found] = results;
        return found?.exists ? { jid: found.jid, exists: true } : { jid: "", exists: false };
      },
      newMessageId: () => generateMessageIDV2(socket.user?.id),
      async sendText(jid, text, messageId) {
        await socket.sendMessage(jid, { text, linkPreview: null }, { messageId });
      },
      onAck(listener) {
        const handler = (node: BinaryNode) => listener(node.attrs.id ?? "", node.attrs.error ?? null);
        socket.ws.on("CB:ack,class:message", handler);
        return () => socket.ws.off("CB:ack,class:message", handler);
      },
    };
  }

  private async sendLoop(sender: ReturnType<typeof createSender>) {
    const { shopId, log } = this.options;
    // Servis yeniden başlayınca son mesajın zamanı bilinmez; ilk mesajdan önce de beklenir.
    let wait = paceMs();
    while (await this.sleep(wait)) {
      if (!this.connected) {
        wait = 5_000;
        continue;
      }
      try {
        wait = await sender.next();
      } catch (error) {
        log.error({ shopId, err: error }, "gönderim adımı başarısız");
        wait = Math.max(RETRY_MS, paceMs());
      }
    }
  }

  /** Süre dolunca true, oturum kapanırken false. */
  private sleep(ms: number): Promise<boolean> {
    const { signal } = this.abort;
    return new Promise((resolve) => {
      if (signal.aborted) return resolve(false);
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", done);
        resolve(!signal.aborted);
      };
      const timer = setTimeout(done, ms);
      signal.addEventListener("abort", done);
    });
  }

  private report(value: ConnectionStatus, phone: string | null = null) {
    this.status = { value, phone };
    this.statusSaved = false;
    void this.flushStatus();
  }

  /** Son durumu yazar; veritabanına ulaşılamadıysa ana döngü yeniden çağırır. */
  flushStatus(): Promise<void> {
    this.statusQueue = this.statusQueue.then(async () => {
      const status = this.status;
      if (this.statusSaved || !status || this.closing) return;
      try {
        await this.options.db.setStatus(status.value, { phone: status.phone });
        if (this.status === status) this.statusSaved = true;
      } catch (error) {
        this.options.log.error({ shopId: this.options.shopId, err: error }, "durum yazılamadı");
      }
    });
    return this.statusQueue;
  }

  /** WhatsApp bağlantıyı kalıcı kapattı: servis durur, panel owner'dan yeniden bağlamasını ister. */
  private async halt(statusCode: number | undefined, isLoggedIn: boolean) {
    const { shopId, db, log } = this.options;
    const reason = stopReason(statusCode, isLoggedIn);
    this.halting = true;
    log.warn({ shopId, statusCode, reason: reason.code }, "bağlantı durduruldu");
    await this.close();
    try {
      if (reason.forget) await db.removeSession(reason.code);
      else await db.setStatus("stopped", { reason: reason.code });
    } catch (error) {
      // Kilit sürüyor: ana döngü yeniden bağlanmayı dener ve aynı sonuca varır.
      log.error({ shopId, err: error }, "durdurma yazılamadı");
    } finally {
      this.halting = false;
    }
  }

  /** Owner numarayı kaldırdı: telefondaki bağlı cihaz kaydı da silinir. */
  async remove() {
    if (this.connected && this.socket) await withTimeout(this.socket.logout(), 10_000);
    await this.close();
    await this.options.db.removeSession(null);
  }

  /** Bağlantıyı bırakır; oturum veritabanında kalır. */
  close(): Promise<void> {
    this.closing ??= (async () => {
      this.abort.abort();
      // Sürmekte olan gönderimin sonucunu yazması için kısa süre tanınır.
      if (this.connected) await withTimeout(this.sending, 5_000);
      this.connected = false;
      if (this.socket) await withTimeout(this.socket.destroy(), 5_000);
      this.closed = true;
    })();
    return this.closing;
  }
}
