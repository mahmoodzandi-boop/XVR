interface User {
  id: string;
  name: string;
  nickname: string;
  role: string;
  playerId?: string;
  captainRank?: number | null;
  isOwner?: boolean;
  pin: string;
}

interface SafeUser {
  id: string;
  name: string;
  nickname: string;
  role: string;
  playerId?: string;
  captainRank?: number | null;
  isOwner?: boolean;
}

interface SessionRecord {
  user: SafeUser;
  createdAt: number;
  expiresAt: number;
}

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: string;
}

interface SyncEvent {
  id: string;
  revision: number;
  type: "data_updated";
  changedSections: string[];
  actor: { id: string; name: string; role: string };
  createdAt: string;
}

interface AppData {
  players: unknown[];
  trainings: unknown[];
  matches: unknown[];
  payments: unknown[];
  announcements: unknown[];
  videos: unknown[];
  equipment: unknown[];
  tactics: unknown[];
  activities: unknown[];
  notifications: unknown[];
  achievements: unknown[];
  challenges: unknown[];
  club: Record<string, unknown>;
  [key: string]: unknown;
}

interface StorageLike {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete?(key: string): Promise<boolean>;
  transaction?<T>(callback: (txn: StorageLike) => Promise<T>): Promise<T>;
}

interface DurableObjectStateLike {
  storage: StorageLike;
}

interface RoomStub {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  CHAT_ROOM: {
    idFromName(name: string): unknown;
    get(id: unknown): RoomStub;
  };
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

interface ServerWebSocket extends WebSocket {
  accept(): void;
}

interface WebSocketPairLike {
  0: WebSocket;
  1: ServerWebSocket;
}

declare const WebSocketPair: { new (): WebSocketPairLike };

// =====================================================
// USERS
// حساب‌های واقعی فعلی XVR را از نسخه اصلی در این آرایه قرار بده.
// رمزهای ورود را در هیچ API عمومی برنگردان.
// =====================================================
const users: User[] = [
  // آبجکت‌های کاربران فعلی XVR را اینجا قرار بده.
];

// =====================================================
// CONFIGURATION
// =====================================================
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_MESSAGES = 1000;
const MESSAGE_HISTORY_RESPONSE = 250;
const MAX_SYNC_EVENTS = 600;
const MAX_JSON_BYTES = 2_000_000;
const MAX_MESSAGE_LENGTH = 1500;
const DATA_KEY = "xvr:app-data:v1";
const REVISION_KEY = "xvr:data-revision:v1";
const EVENTS_KEY = "xvr:sync-events:v1";
const MESSAGES_KEY = "messages"; // حفظ سازگاری با تاریخچه پیام‌های نسخه قبلی

const EMPTY_DATA: AppData = {
  players: [],
  trainings: [],
  matches: [],
  payments: [],
  announcements: [],
  videos: [],
  equipment: [],
  tactics: [],
  activities: [],
  notifications: [],
  achievements: [],
  challenges: [],
  club: {}
};

// =====================================================
// HELPERS
// =====================================================
function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...extraHeaders
    }
  });
}

function safeUser(user: User): SafeUser {
  const { pin: _pin, ...safe } = user;
  return safe;
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function randomToken(): string {
  return `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getToken(request: Request, url: URL): string {
  const authorization = request.headers.get("Authorization") || "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }
  return url.searchParams.get("token") || "";
}

function actorOf(user: SafeUser) {
  return { id: user.id, name: user.name, role: user.role };
}

function canManageAllData(user: SafeUser): boolean {
  const role = normalizeDigits(String(user.role || "")).toLowerCase();
  return Boolean(user.isOwner) || ["admin", "owner", "coach", "سرمربی", "مربی"].includes(role);
}

function defaultData(): AppData {
  return structuredClone(EMPTY_DATA);
}

function validSectionName(name: string): boolean {
  return /^[a-zA-Z0-9_-]{1,60}$/.test(name);
}

async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_JSON_BYTES) throw new Error("PAYLOAD_TOO_LARGE");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_JSON_BYTES) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }
  return JSON.parse(text);
}

function isExpired(session: SessionRecord): boolean {
  return !session || !session.expiresAt || session.expiresAt <= Date.now();
}

// =====================================================
// MAIN CLOUDFLARE WORKER
// =====================================================
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/") || url.pathname === "/ws") {
      const id = env.CHAT_ROOM.idFromName("verja-public-room");
      return env.CHAT_ROOM.get(id).fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};

// =====================================================
// DURABLE OBJECT: CENTRAL XVR DATA + REALTIME ROOM
// =====================================================
export class ChatRoom {
  private state: DurableObjectStateLike;
  private sockets = new Set<ServerWebSocket>();
  private loginAttempts = new Map<string, { count: number; resetAt: number }>();

  constructor(state: DurableObjectStateLike, _env: Env) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": url.origin,
          "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization, If-Match",
          "Access-Control-Max-Age": "86400"
        }
      });
    }

    if (request.method === "POST" && path === "/api/login") return this.login(request);
    if (path === "/api/health" && request.method === "GET") return this.health();
    if (path === "/ws") return this.webSocket(request, url);

    if (!path.startsWith("/api/")) return json({ error: "درخواست نامعتبر است." }, 404);

    const token = getToken(request, url);
    const user = await this.authenticate(token);
    if (!user) return json({ error: "نشست معتبر نیست؛ دوباره وارد شوید." }, 401);

    if (request.method === "POST" && path === "/api/logout") {
      if (token) await this.state.storage.delete?.(`session:${token}`);
      return json({ success: true });
    }

    if (path === "/api/me" && request.method === "GET") {
      return json({ user, serverTime: new Date().toISOString() });
    }

    if (path === "/api/messages" && request.method === "GET") {
      const messages = await this.getMessages();
      return json({ messages: messages.slice(-MESSAGE_HISTORY_RESPONSE) });
    }

    if (path === "/api/data" && request.method === "GET") return this.getData(user);
    if (path === "/api/data" && (request.method === "PUT" || request.method === "POST")) {
      return this.replaceData(request, user);
    }
    if (path === "/api/data" && request.method === "PATCH") return this.patchData(request, user);

    if (path === "/api/sync" && request.method === "GET") return this.syncSince(url, user);
    if (path === "/api/sync" && request.method === "POST") return this.applySync(request, user);

    if (path === "/api/notifications" && request.method === "GET") {
      const data = await this.getStoredData();
      const notifications = Array.isArray(data.notifications) ? data.notifications : [];
      return json({ notifications, revision: await this.getRevision() });
    }

    if (path === "/api/admin/overview" && request.method === "GET") {
      if (!canManageAllData(user)) return json({ error: "دسترسی مجاز نیست." }, 403);
      const data = await this.getStoredData();
      return json({
        revision: await this.getRevision(),
        sections: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, Array.isArray(value) ? value.length : isRecord(value) ? Object.keys(value).length : 1])),
        connectedClients: this.sockets.size,
        messageCount: (await this.getMessages()).length,
        serverTime: new Date().toISOString()
      });
    }

    return json({ error: "مسیر پیدا نشد." }, 404);
  }

  // -------------------------------------------------
  // AUTHENTICATION + SESSION MANAGEMENT
  // -------------------------------------------------
  private async login(request: Request): Promise<Response> {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const attempt = this.loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 60_000 };
    if (attempt.resetAt <= Date.now()) {
      attempt.count = 0;
      attempt.resetAt = Date.now() + 60_000;
    }
    if (attempt.count >= 12) return json({ error: "تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره امتحان کنید." }, 429);

    let body: { name?: string; pin?: string };
    try {
      body = await readJsonBody(request) as { name?: string; pin?: string };
    } catch {
      return json({ error: "درخواست ورود نامعتبر است." }, 400);
    }

    const name = String(body.name || "").trim().replace(/\s+/g, " ");
    const pin = normalizeDigits(String(body.pin || "")).trim();
    const user = users.find(item => item.name.trim().replace(/\s+/g, " ") === name && normalizeDigits(item.pin) === pin);

    if (!user) {
      attempt.count += 1;
      this.loginAttempts.set(ip, attempt);
      return json({ error: "نام کامل یا رمز ورود نادرست است." }, 401);
    }

    this.loginAttempts.delete(ip);
    const token = randomToken();
    const publicUser = safeUser(user);
    const now = Date.now();
    const session: SessionRecord = { user: publicUser, createdAt: now, expiresAt: now + SESSION_TTL_MS };
    await this.state.storage.put(`session:${token}`, session);

    return json({ user: publicUser, token, expiresAt: session.expiresAt });
  }

  private async authenticate(token: string): Promise<SafeUser | null> {
    if (!token || token.length > 200) return null;
    const stored = await this.state.storage.get<SessionRecord | SafeUser>(`session:${token}`);
    if (!stored) return null;

    // سازگاری با نشست‌های قدیمی که مستقیماً SafeUser ذخیره می‌کردند.
    if ("user" in stored && stored.user) {
      if (isExpired(stored as SessionRecord)) {
        await this.state.storage.delete?.(`session:${token}`);
        return null;
      }
      return stored.user;
    }
    return stored as SafeUser;
  }

  private async health(): Promise<Response> {
    return json({
      status: "ok",
      service: "XVR Central Sync",
      revision: await this.getRevision(),
      serverTime: new Date().toISOString(),
      connectedClients: this.sockets.size
    });
  }

  // -------------------------------------------------
  // CENTRAL DATA STORAGE
  // -------------------------------------------------
  private async getStoredData(): Promise<AppData> {
    const stored = await this.state.storage.get<AppData>(DATA_KEY);
    if (stored && isRecord(stored)) return { ...defaultData(), ...stored } as AppData;

    // مهاجرت خودکار از کلید احتمالی قدیمی، در صورت وجود.
    const legacy = await this.state.storage.get<AppData>("appData");
    if (legacy && isRecord(legacy)) {
      const migrated = { ...defaultData(), ...legacy } as AppData;
      await this.state.storage.put(DATA_KEY, migrated);
      await this.state.storage.put(REVISION_KEY, 1);
      return migrated;
    }
    return defaultData();
  }

  private async getRevision(): Promise<number> {
    return (await this.state.storage.get<number>(REVISION_KEY)) || 0;
  }

  private async getEvents(): Promise<SyncEvent[]> {
    return (await this.state.storage.get<SyncEvent[]>(EVENTS_KEY)) || [];
  }

  private async getMessages(): Promise<Message[]> {
    return (await this.state.storage.get<Message[]>(MESSAGES_KEY)) || [];
  }

  private async getData(_user: SafeUser): Promise<Response> {
    const [data, revision] = await Promise.all([this.getStoredData(), this.getRevision()]);
    return json({ data, revision, serverTime: new Date().toISOString() });
  }

  private async replaceData(request: Request, user: SafeUser): Promise<Response> {
    if (!canManageAllData(user)) return json({ error: "برای جایگزینی کامل اطلاعات، دسترسی مدیر یا مربی لازم است." }, 403);
    let body: unknown;
    try { body = await readJsonBody(request); }
    catch (error) { return json({ error: error instanceof Error && error.message === "PAYLOAD_TOO_LARGE" ? "حجم اطلاعات بیش از حد مجاز است." : "ساختار اطلاعات نامعتبر است." }, 400); }

    const record = isRecord(body) ? body : null;
    const incoming = record && "data" in record ? record.data : body;
    if (!isRecord(incoming)) return json({ error: "داده ارسالی باید یک شیء معتبر باشد." }, 400);
    const expected = this.readExpectedRevision(request, record?.revision);
    const currentRevision = await this.getRevision();
    if (expected !== null && expected !== currentRevision) return this.conflictResponse(currentRevision);

    const next = { ...defaultData(), ...incoming } as AppData;
    const changedSections = Object.keys(next);
    return this.commitData(next, changedSections, user, currentRevision);
  }

  private async patchData(request: Request, user: SafeUser): Promise<Response> {
    let body: unknown;
    try { body = await readJsonBody(request); }
    catch (error) { return json({ error: error instanceof Error && error.message === "PAYLOAD_TOO_LARGE" ? "حجم اطلاعات بیش از حد مجاز است." : "درخواست نامعتبر است." }, 400); }
    if (!isRecord(body)) return json({ error: "ساختار درخواست نامعتبر است." }, 400);

    const expected = this.readExpectedRevision(request, body.revision);
    const currentRevision = await this.getRevision();
    if (expected !== null && expected !== currentRevision) return this.conflictResponse(currentRevision);

    const current = await this.getStoredData();
    const next = { ...current } as AppData;
    const changedSections: string[] = [];

    if (typeof body.section === "string" && validSectionName(body.section) && "value" in body) {
      if (!canManageAllData(user) && ["payments", "equipment", "club", "players"].includes(body.section)) {
        return json({ error: "برای تغییر این بخش دسترسی کافی ندارید." }, 403);
      }
      next[body.section] = body.value;
      changedSections.push(body.section);
    } else {
      const patch = isRecord(body.patch) ? body.patch : null;
      if (!patch) return json({ error: "باید section/value یا patch ارسال شود." }, 400);
      const restricted = ["payments", "equipment", "club", "players"];
      for (const [section, value] of Object.entries(patch)) {
        if (!validSectionName(section)) continue;
        if (!canManageAllData(user) && restricted.includes(section)) continue;
        next[section] = value;
        changedSections.push(section);
      }
      if (!changedSections.length) return json({ error: "هیچ بخش مجازی برای تغییر ارسال نشده است." }, 403);
    }

    return this.commitData(next, changedSections, user, currentRevision);
  }

  private readExpectedRevision(request: Request, bodyRevision: unknown): number | null {
    const header = request.headers.get("If-Match");
    const raw = bodyRevision ?? (header ? header.replaceAll('"', "") : undefined);
    if (raw === undefined || raw === null || raw === "") return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : -1;
  }

  private conflictResponse(currentRevision: number): Response {
    return json({
      error: "اطلاعات روی سرور توسط کاربر دیگری تغییر کرده است.",
      code: "REVISION_CONFLICT",
      revision: currentRevision,
      syncRequired: true
    }, 409);
  }

  private async commitData(data: AppData, changedSections: string[], user: SafeUser, currentRevision: number): Promise<Response> {
    const revision = currentRevision + 1;
    const event: SyncEvent = {
      id: crypto.randomUUID(),
      revision,
      type: "data_updated",
      changedSections: [...new Set(changedSections)],
      actor: actorOf(user),
      createdAt: new Date().toISOString()
    };

    const save = async (storage: StorageLike) => {
      await storage.put(DATA_KEY, data);
      await storage.put(REVISION_KEY, revision);
      const oldEvents = (await storage.get<SyncEvent[]>(EVENTS_KEY)) || [];
      await storage.put(EVENTS_KEY, [...oldEvents, event].slice(-MAX_SYNC_EVENTS));
    };

    try {
      if (this.state.storage.transaction) {
        await this.state.storage.transaction(async txn => save(txn));
      } else {
        await save(this.state.storage);
      }
    } catch {
      return json({ error: "ذخیره اطلاعات روی سرور ناموفق بود؛ دوباره تلاش کنید." }, 500);
    }

    this.broadcast({ type: "data_updated", revision, changedSections: event.changedSections, event });
    return json({ success: true, revision, changedSections: event.changedSections, serverTime: event.createdAt });
  }

  // -------------------------------------------------
  // INCREMENTAL SYNC + OFFLINE RECOVERY
  // -------------------------------------------------
  private async syncSince(url: URL, _user: SafeUser): Promise<Response> {
    const sinceRaw = Number(url.searchParams.get("since") || 0);
    const since = Number.isInteger(sinceRaw) && sinceRaw >= 0 ? sinceRaw : 0;
    const [revision, events] = await Promise.all([this.getRevision(), this.getEvents()]);

    if (since === revision) return json({ mode: "unchanged", revision, events: [] });

    const oldestRevision = events.length ? events[0].revision : revision;
    const canReplay = since >= oldestRevision - 1 && since < revision;
    if (canReplay) {
      return json({
        mode: "events",
        revision,
        events: events.filter(event => event.revision > since)
      });
    }

    return json({
      mode: "snapshot",
      revision,
      data: await this.getStoredData(),
      reason: "cursor_expired_or_unknown"
    });
  }

  private async applySync(request: Request, user: SafeUser): Promise<Response> {
    // مسیر واحد برای کلاینت‌هایی که درخواست sync را به صورت POST می‌فرستند.
    return this.patchData(request, user);
  }

  // -------------------------------------------------
  // WEBSOCKET REALTIME
  // -------------------------------------------------
  private async webSocket(request: Request, url: URL): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return json({ error: "درخواست WebSocket معتبر نیست." }, 426);
    }

    const token = getToken(request, url);
    const user = await this.authenticate(token);
    if (!user) return json({ error: "نشست معتبر نیست." }, 401);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    this.sockets.add(server);

    const [messages, revision] = await Promise.all([this.getMessages(), this.getRevision()]);
    server.send(JSON.stringify({ type: "connected", revision, serverTime: new Date().toISOString() }));
    server.send(JSON.stringify({ type: "history", messages: messages.slice(-MESSAGE_HISTORY_RESPONSE) }));

    server.addEventListener("message", event => {
      void this.handleSocketMessage(server, user, event.data);
    });
    server.addEventListener("close", () => this.sockets.delete(server));
    server.addEventListener("error", () => this.sockets.delete(server));

    return new Response(null, { status: 101, webSocket: client } as ResponseInit & { webSocket: WebSocket });
  }

  private async handleSocketMessage(socket: ServerWebSocket, user: SafeUser, raw: unknown): Promise<void> {
    try {
      const body = JSON.parse(String(raw));
      if (!isRecord(body)) return;

      if (body.type === "sync_request") {
        const revision = await this.getRevision();
        socket.send(JSON.stringify({ type: "sync_available", revision }));
        return;
      }

      if (body.type !== "message") return;
      const text = String(body.text || "").trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!text) return;

      const messages = await this.getMessages();
      const item: Message = {
        id: crypto.randomUUID(),
        senderId: user.id,
        senderName: user.name,
        senderRole: user.role,
        text,
        createdAt: new Date().toISOString()
      };
      messages.push(item);
      await this.state.storage.put(MESSAGES_KEY, messages.slice(-MAX_MESSAGES));
      this.broadcast({ type: "message", message: item });
    } catch {
      try { socket.send(JSON.stringify({ type: "error", error: "پیام ارسالی معتبر نیست." })); } catch { this.sockets.delete(socket); }
    }
  }

  private broadcast(payload: unknown): void {
    const packet = JSON.stringify(payload);
    for (const socket of this.sockets) {
      try {
        socket.send(packet);
      } catch {
        this.sockets.delete(socket);
      }
    }
  }
}
