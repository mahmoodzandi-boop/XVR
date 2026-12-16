
interface User {
  id: string;
  name: string;
  nickname?: string;
  role: string;
  playerId?: string;
  captainRank?: number;
  isOwner?: boolean;
  pin: string;
}

interface SafeUser {
  id: string;
  name: string;
  nickname?: string;
  role: string;
  playerId?: string;
  captainRank?: number;
  isOwner?: boolean;
}

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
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
  club: Record<string, unknown>;
}

interface SessionRecord {
  user: SafeUser;
  expiresAt: number;
}

interface Env {
  CHAT_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
}

const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const DATA_KEY = "xvr:app-data:v1";
const REVISION_KEY = "xvr:data-revision:v1";
const MESSAGE_KEY = "messages";
const PREFIX = "\u2063XVR1:";
const MAX_MESSAGES = 1000;

const DATA_KEYS = [
  "players",
  "trainings",
  "matches",
  "payments",
  "announcements",
  "videos",
  "equipment",
  "tactics",
  "activities",
  "club"
] as const;

type DataKey = typeof DATA_KEYS[number];

const REACTIONS = ["👍", "❤️", "😂", "🔥", "⚽", "👏"];

const users: User[] = [
  { id: "coach01", name: "هاکان نصرتی ", nickname: "سرمربی", role: "coach", pin: "8264" },
  { id: "p01", name: "امیرعلی رضاییان", nickname: "بست پلیر", role: "captain", playerId: "p01", captainRank: 2, pin: "4827" },
  { id: "p02", name: "سامیار زندی", nickname: "تانک مرکز", role: "captain", playerId: "p02", captainRank: 1, pin: "6159" },
  { id: "p03", name: "حسام قربانی", nickname: "موشک‌زن", role: "captain", playerId: "p03", captainRank: 3, pin: "7304" },
  { id: "p04", name: "احسان قربانی", nickname: "نیم‌وجبی جادویی", role: "player", playerId: "p04", pin: "2961" },
  { id: "p05", name: "علیرضا داداش‌پور", nickname: "غول دفاع", role: "player", playerId: "p05", pin: "8542" },
  { id: "p06", name: "یاسین همراهی", nickname: "ستاره کوچک", role: "player", playerId: "p06", pin: "1738" },
  { id: "p07", name: "امیررضا کردورکانه", nickname: "پدافند کوچولو", role: "player", playerId: "p07", pin: "9406" },
  { id: "p08", name: "حسام کردورکانه", nickname: "باتجربه قوی", role: "player", playerId: "p08", pin: "5283" },
  { id: "p09", name: "پویان ظرافتی", nickname: "فرفره طلایی", role: "player", playerId: "p09", pin: "3617" },
  { id: "p10", name: "پارسا ظرافتی", nickname: "دینامیت", role: "player", playerId: "p10", pin: "7049" },
  { id: "p11", name: "مهدی لطفی", nickname: "دیوار خاموش", role: "player", playerId: "p11", pin: "2195" },
  { id: "p12", name: "مبین محمدی", nickname: "ستاره کوچولو", role: "player", playerId: "p12", pin: "6831" },
  { id: "p13", name: "سامیار جواهری", nickname: "پرحرف کوچیک", role: "player", playerId: "p13", pin: "4570" },
  { id: "p14", name: "ارسلان ترکاشوند", nickname: "سنگر دفاعی", role: "player", playerId: "p14", pin: "8924" },
  { id: "p15", name: "محمدمهدی احمدی", nickname: "شاه‌مهره", role: "player", playerId: "p15", pin: "1463" },
  { id: "p16", name: "امیررضا رجبی", nickname: "تخس طلایی", role: "player", playerId: "p16", pin: "9752" },
  { id: "p17", name: "محمد علی محمدی", nickname: "جادوگر چپ‌پا", role: "player", playerId: "p17", pin: "5308" }
];

function safeUser(user: User): SafeUser {
  const { pin: _pin, ...safe } = user;
  return safe;
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

function normalizeName(value: string): string {
  return value.trim().normalize("NFC");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPrivileged(user: SafeUser): boolean {
  return user.role === "coach" || user.role === "admin";
}

function canEditData(user: SafeUser, key: DataKey): boolean {
  if (isPrivileged(user)) return true;
  return user.role === "captain" && key === "tactics";
}

function validAppData(value: unknown): value is AppData {
  if (!isObject(value)) return false;

  return DATA_KEYS.every(key => {
    if (key === "club") return isObject(value[key]);
    return Array.isArray(value[key]);
  });
}

function getToken(request: Request, url: URL): string {
  const authorization = request.headers.get("Authorization");
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice(7).trim();
  }
  return url.searchParams.get("token") ?? "";
}

function visibleData(data: AppData, user: SafeUser): AppData {
  const result = structuredClone(data);

  if (user.role === "player") {
    result.players = result.players.map(raw => {
      if (!isObject(raw)) return raw;
      if (raw.id === user.playerId) return raw;

      return {
        ...raw,
        phone: "",
        birthDate: "",
        notes: ""
      };
    });

    result.payments = result.payments.filter(
      raw => isObject(raw) && raw.playerId === user.playerId
    );

    result.equipment = result.equipment.filter(
      raw => isObject(raw) && raw.playerId === user.playerId
    );
  } else if (user.role === "captain") {
    result.payments = [];
    result.equipment = [];
    result.players = result.players.map(raw => {
      if (!isObject(raw)) return raw;
      return { ...raw, phone: "", birthDate: "", notes: "" };
    });
  }

  return result;
}

export class ChatRoom {
  private messageRate = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private state: DurableObjectState,
    private env: Env
  ) {}

  private async authenticate(token: string): Promise<SafeUser | null> {
    if (!token) return null;

    const record = await this.state.storage.get<SessionRecord | SafeUser>(
      `session:${token}`
    );

    if (!record) return null;

    // Compatibility with older sessions.
    if ("user" in record && "expiresAt" in record) {
      if (record.expiresAt <= Date.now()) {
        await this.state.storage.delete(`session:${token}`);
        return null;
      }
      return record.user;
    }

    return record as SafeUser;
  }

  private async history(): Promise<Message[]> {
    return await this.state.storage.get<Message[]>(MESSAGE_KEY) ?? [];
  }

  private async revision(): Promise<number> {
    return await this.state.storage.get<number>(REVISION_KEY) ?? 0;
  }

  private async broadcast(payload: unknown): Promise<void> {
    const encoded = JSON.stringify(payload);

    for (const socket of this.state.getWebSockets()) {
      try {
        socket.send(encoded);
      } catch {
        // اتصال نامعتبر؛ سایر کاربران همچنان پیام را دریافت می‌کنند.
      }
    }
  }

  private async sendDataUpdate(revision: number, user: SafeUser): Promise<void> {
    await this.broadcast({
      type: "data_updated",
      revision,
      updatedBy: user.name
    });
  }

  private async login(request: Request): Promise<Response> {
    let body: { name?: string; pin?: string };

    try {
      body = await request.json();
    } catch {
      return json({ error: "درخواست نامعتبر است." }, 400);
    }

    const name = normalizeName(String(body.name ?? ""));
    const pin = String(body.pin ?? "");

    if (!name || !/^\d{4}$/.test(pin)) {
      return json({ error: "نام یا رمز ورود معتبر نیست." }, 400);
    }

    const rateKey = `login-rate:${name}`;
    const rate = await this.state.storage.get<{ count: number; resetAt: number }>(rateKey);
    const now = Date.now();

    if (rate && rate.resetAt > now && rate.count >= 8) {
      return json({ error: "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید." }, 429);
    }

    const user = users.find(
      item => normalizeName(item.name) === name && item.pin === pin
    );

    if (!user) {
      const next = rate && rate.resetAt > now
        ? { count: rate.count + 1, resetAt: rate.resetAt }
        : { count: 1, resetAt: now + 10 * 60 * 1000 };

      await this.state.storage.put(rateKey, next);
      return json({ error: "نام کاربری یا رمز ورود اشتباه است." }, 401);
    }

    await this.state.storage.delete(rateKey);

    const token = crypto.randomUUID();
    const publicUser = safeUser(user);

    await this.state.storage.put(`session:${token}`, {
      user: publicUser,
      expiresAt: now + SESSION_TTL
    } satisfies SessionRecord);

    return json({ user: publicUser, token });
  }

  private async getData(user: SafeUser): Promise<Response> {
    const data = await this.state.storage.get<AppData>(DATA_KEY);
    const revision = await this.revision();

    return json({
      data: data ? visibleData(data, user) : null,
      revision
    });
  }

  private async bootstrapData(request: Request, user: SafeUser): Promise<Response> {
    if (!isPrivileged(user)) {
      return json({ error: "اجازه مقداردهی اولیه اطلاعات را ندارید." }, 403);
    }

    let body: { data?: unknown };
    try {
      body = await request.json();
    } catch {
      return json({ error: "اطلاعات ارسالی معتبر نیست." }, 400);
    }

    if (!validAppData(body.data)) {
      return json({ error: "ساختار اطلاعات باشگاه معتبر نیست." }, 400);
    }

    const result = await this.state.storage.transaction(async transaction => {
      const existing = await transaction.get<AppData>(DATA_KEY);

      if (existing) {
        return {
          created: false,
          data: existing,
          revision: await transaction.get<number>(REVISION_KEY) ?? 0
        };
      }

      const revision = 1;
      await transaction.put(DATA_KEY, body.data as AppData);
      await transaction.put(REVISION_KEY, revision);

      return { created: true, data: body.data as AppData, revision };
    });

    if (result.created) {
      await this.sendDataUpdate(result.revision, user);
    }

    return json({
      data: visibleData(result.data, user),
      revision: result.revision,
      created: result.created
    });
  }

  private async updateOneData(
    request: Request,
    user: SafeUser
  ): Promise<Response> {
    let body: { key?: string; value?: unknown; revision?: number };

    try {
      body = await request.json();
    } catch {
      return json({ error: "درخواست نامعتبر است." }, 400);
    }

    const key = body.key as DataKey;

    if (!DATA_KEYS.includes(key)) {
      return json({ error: "بخش درخواستی معتبر نیست." }, 400);
    }

    if (!canEditData(user, key)) {
      return json({ error: "برای تغییر این بخش دسترسی ندارید." }, 403);
    }

    if (key === "club" ? !isObject(body.value) : !Array.isArray(body.value)) {
      return json({ error: "ساختار اطلاعات ارسالی معتبر نیست." }, 400);
    }

    const result = await this.state.storage.transaction(async transaction => {
      const current = await transaction.get<AppData>(DATA_KEY);
      const currentRevision = await transaction.get<number>(REVISION_KEY) ?? 0;

      if (!current) {
        return { error: "اطلاعات باشگاه هنوز مقداردهی اولیه نشده است." };
      }

      if (typeof body.revision === "number" && body.revision !== currentRevision) {
        return {
          conflict: true,
          data: current,
          revision: currentRevision
        };
      }

      const updated: AppData = {
        ...current,
        [key]: body.value
      };

      const nextRevision = currentRevision + 1;

      await transaction.put(DATA_KEY, updated);
      await transaction.put(REVISION_KEY, nextRevision);

      return {
        data: updated,
        revision: nextRevision
      };
    });

    if ("error" in result) {
      return json({ error: result.error }, 409);
    }

    if ("conflict" in result) {
      return json({
        error: "اطلاعات توسط کاربر دیگری تغییر کرده است.",
        conflict: true,
        data: visibleData(result.data, user),
        revision: result.revision
      }, 409);
    }

    await this.sendDataUpdate(result.revision, user);

    return json({
      data: visibleData(result.data, user),
      revision: result.revision
    });
  }

  private async replaceData(
    request: Request,
    user: SafeUser
  ): Promise<Response> {
    if (!isPrivileged(user)) {
      return json({ error: "فقط مربی یا مدیر می‌تواند پشتیبان را بازیابی کند." }, 403);
    }

    let body: { data?: unknown; revision?: number };

    try {
      body = await request.json();
    } catch {
      return json({ error: "درخواست نامعتبر است." }, 400);
    }

    if (!validAppData(body.data)) {
      return json({ error: "ساختار فایل پشتیبان معتبر نیست." }, 400);
    }

    const result = await this.state.storage.transaction(async transaction => {
      const currentRevision = await transaction.get<number>(REVISION_KEY) ?? 0;

      if (typeof body.revision === "number" && body.revision !== currentRevision) {
        return { conflict: true, revision: currentRevision };
      }

      const nextRevision = currentRevision + 1;
      await transaction.put(DATA_KEY, body.data as AppData);
      await transaction.put(REVISION_KEY, nextRevision);

      return { revision: nextRevision };
    });

    if ("conflict" in result) {
      return json({
        error: "اطلاعات تغییر کرده است؛ ابتدا دوباره همگام‌سازی کنید.",
        conflict: true,
        revision: result.revision
      }, 409);
    }

    await this.sendDataUpdate(result.revision, user);

    return json({
      success: true,
      data: visibleData(body.data as AppData, user),
      revision: result.revision
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/login" && request.method === "POST") {
      return this.login(request);
    }

    if (path === "/api/health") {
      return json({
        ok: true,
        service: "XVR",
        time: new Date().toISOString()
      });
    }

    if (path === "/api/session" && request.method === "GET") {
      const user = await this.authenticate(getToken(request, url));
      return user
        ? json({ user })
        : json({ error: "نشست معتبر نیست." }, 401);
    }

    if (path === "/api/logout" && request.method === "POST") {
      const token = getToken(request, url);
      if (token) await this.state.storage.delete(`session:${token}`);
      return json({ success: true });
    }

    if (path === "/api/messages" && request.method === "GET") {
      const user = await this.authenticate(getToken(request, url));
      if (!user) return json({ error: "نشست معتبر نیست." }, 401);
      return json({ messages: await this.history() });
    }

    if (path === "/api/data") {
      const user = await this.authenticate(getToken(request, url));
      if (!user) return json({ error: "نشست معتبر نیست." }, 401);

      if (request.method === "GET") return this.getData(user);
      if (request.method === "POST") return this.bootstrapData(request, user);
      if (request.method === "PATCH") return this.updateOneData(request, user);
      if (request.method === "PUT") return this.replaceData(request, user);

      return json({ error: "متد پشتیبانی نمی‌شود." }, 405);
    }

    if (path === "/ws") {
      const user = await this.authenticate(getToken(request, url));
      if (!user) return json({ error: "نشست معتبر نیست." }, 401);

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];

      this.state.acceptWebSocket(server, [user.id]);
      server.serializeAttachment(user);

      server.send(JSON.stringify({
        type: "history",
        messages: await this.history()
      }));

      return new Response(null, {
        status: 101,
        webSocket: client
      } as ResponseInit);
    }

    return json({ error: "مسیر پیدا نشد." }, 404);
  }

  private allowMessage(userId: string): boolean {
    const now = Date.now();
    const current = this.messageRate.get(userId);

    if (!current || current.resetAt <= now) {
      this.messageRate.set(userId, {
        count: 1,
        resetAt: now + 10_000
      });
      return true;
    }

    if (current.count >= 12) return false;

    current.count += 1;
    return true;
  }

  private async validateEnvelope(
    text: string,
    user: SafeUser,
    messages: Message[]
  ): Promise<boolean> {
    if (!text.startsWith(PREFIX)) return true;

    let action: Record<string, unknown>;

    try {
      const parsed: unknown = JSON.parse(text.slice(PREFIX.length));
      if (!isObject(parsed)) return false;
      action = parsed;
    } catch {
      return false;
    }

    const kind = action.kind;
    const targetId = String(action.targetId ?? "");
    const target = messages.find(message => message.id === targetId);

    if (kind === "message") {
      return typeof action.text === "string" &&
        action.text.trim().length > 0 &&
        action.text.length <= 1100 &&
        (action.font === undefined ||
          ["inherit", "Tahoma", "Arial", "serif", "monospace"].includes(String(action.font))) &&
        (action.replyTo === undefined ||
          (typeof action.replyTo === "string" &&
            messages.some(message => message.id === action.replyTo)));
    }

    if (kind === "edit") {
      return !!target &&
        target.senderId === user.id &&
        typeof action.text === "string" &&
        action.text.trim().length > 0 &&
        action.text.length <= 1100;
    }

    if (kind === "delete") {
      return !!target &&
        (target.senderId === user.id || isPrivileged(user));
    }

    if (kind === "reaction") {
      return !!target && REACTIONS.includes(String(action.emoji));
    }

    if (kind === "poll") {
      const options = action.options;
      return typeof action.question === "string" &&
        action.question.trim().length > 0 &&
        action.question.length <= 200 &&
        Array.isArray(options) &&
        options.length >= 2 &&
        options.length <= 6 &&
        options.every(option =>
          typeof option === "string" &&
          option.trim().length > 0 &&
          option.length <= 80
        );
    }

    if (kind === "vote") {
      if (!target || !Number.isInteger(action.option)) return false;

      const envelope = target.text.startsWith(PREFIX)
        ? JSON.parse(target.text.slice(PREFIX.length)) as { kind?: string; options?: unknown[] }
        : null;

      return envelope?.kind === "poll" &&
        Array.isArray(envelope.options) &&
        Number(action.option) >= 0 &&
        Number(action.option) < envelope.options.length;
    }

    if (kind === "widget") {
      return ["training", "match", "tactic"].includes(String(action.widgetType)) &&
        isObject(action.item) &&
        JSON.stringify(action.item).length <= 1200;
    }

    if (kind === "shiron") {
      return typeof action.query === "string" &&
        action.query.length <= 300 &&
        typeof action.answer === "string" &&
        action.answer.length <= 1100;
    }

    return false;
  }

  async webSocketMessage(
    socket: WebSocket,
    raw: string | ArrayBuffer
  ): Promise<void> {
    if (typeof raw !== "string" || raw.length > 2000) return;

    let input: { type?: string; text?: string };

    try {
      input = JSON.parse(raw);
    } catch {
      return;
    }

    if (input.type !== "message" || typeof input.text !== "string") return;
    if (!input.text.trim() || input.text.length > 1500) return;

    const user = socket.deserializeAttachment() as SafeUser | null;
    if (!user || !this.allowMessage(user.id)) return;

    const messages = await this.history();

    if (!await this.validateEnvelope(input.text, user, messages)) {
      socket.send(JSON.stringify({
        type: "error",
        message: "این عملیات معتبر نیست یا اجازه انجام آن را ندارید."
      }));
      return;
    }

    const message: Message = {
      id: crypto.randomUUID(),
      senderId: user.id,
      senderName: user.name,
      senderRole: user.role,
      text: input.text,
      createdAt: new Date().toISOString()
    };

    messages.push(message);

    await this.state.storage.put(
      MESSAGE_KEY,
      messages.slice(-MAX_MESSAGES)
    );

    await this.broadcast({
      type: "message",
      message
    });
  }

  async webSocketClose(socket: WebSocket): Promise<void> {
    try {
      socket.close();
    } catch {
      // اتصال از قبل بسته شده است.
    }
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    try {
      socket.close(1011, "Connection error");
    } catch {
      // اتصال نامعتبر است.
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/") || url.pathname === "/ws") {
      const id = env.CHAT_ROOM.idFromName("verja-public-room");
      const room = env.CHAT_ROOM.get(id);
      return room.fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};
