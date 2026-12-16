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
  challenges?: unknown[];
  notifications?: unknown[];
  achievements?: unknown[];
  auditEvents?: unknown[];
  [key: string]: unknown;
}

interface SessionRecord {
  user: SafeUser;
  expiresAt: number;
}

interface SocketAttachment {
  user: SafeUser;
  token: string;
}

interface RateRecord {
  count: number;
  resetAt: number;
}

interface Env {
  CHAT_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
}

type ApiResult = {
  error?: string;
  conflict?: boolean;
  revision?: number;
  data?: AppData;
};

const APP_VERSION = "3.0.0";
const DATA_VERSION = 2;

const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;

const DATA_KEY = "xvr:app-data:v1";
const REVISION_KEY = "xvr:data-revision:v1";
const MESSAGE_KEY = "messages";

const PREFIX = "\u2063XVR1:";

const MAX_MESSAGES = 1000;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_DATA_SIZE = 5 * 1024 * 1024;

const MAX_LOGIN_ATTEMPTS = 8;
const LOGIN_WINDOW = 10 * 60 * 1000;

const MAX_MESSAGE_RATE = 12;
const MESSAGE_RATE_WINDOW = 10_000;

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
  "club",
  "challenges",
  "notifications",
  "achievements",
  "auditEvents"
] as const;

type DataKey = typeof DATA_KEYS[number];

const REQUIRED_ARRAY_KEYS = [
  "players",
  "trainings",
  "matches",
  "payments",
  "announcements",
  "videos",
  "equipment",
  "tactics",
  "activities"
] as const;

const REACTIONS = ["👍", "❤️", "😂", "🔥", "⚽", "👏"];

const users: User[] = [
  { id: "coach01", name: "هاکان نصرتی ", nickname: "سرمربی", role: "coach", pin: "8264" },
  { id: "p01", name: "امیرعلی رضاییان", nickname: "بست پلیر", role: "captain", playerId: "p01", captainRank: 2, pin: "4827" },
  { id: "p02", name: "سامیار زندی", nickname: "تانک مرکز", role: "captain", playerId: "p02", captainRank: 1, isOwner: true, pin: "6159" },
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

/* =========================================================
   GENERAL UTILITIES
========================================================= */

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function normalizeName(value: string): string {
  return value
    .trim()
    .normalize("NFC")
    .replace(/\s+/g, " ");
}

function isObject(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function safeUser(user: User): SafeUser {
  const {
    pin: _pin,
    ...safe
  } = user;

  return safe;
}

function isSafeUser(value: unknown): value is SafeUser {
  if (!isObject(value)) return false;

  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    ["admin", "coach", "captain", "player"].includes(
      String(value.role)
    )
  );
}

function isOwner(user: SafeUser): boolean {
  return user.isOwner === true;
}

function isPrivileged(user: SafeUser): boolean {
  return (
    isOwner(user) ||
    user.role === "coach" ||
    user.role === "admin"
  );
}

function canEditData(
  user: SafeUser,
  key: DataKey
): boolean {
  if (isPrivileged(user)) return true;

  return (
    user.role === "captain" &&
    key === "tactics"
  );
}

function validRevision(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function getToken(
  request: Request,
  url: URL
): string {
  const authorization =
    request.headers.get("Authorization");

  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice(7).trim();
  }

  return url.searchParams.get("token") ?? "";
}

function bodySize(value: unknown): number {
  try {
    return new TextEncoder().encode(
      JSON.stringify(value)
    ).length;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/* =========================================================
   DATA VALIDATION
========================================================= */

function validAppData(
  value: unknown
): value is AppData {
  if (!isObject(value)) return false;

  for (const key of REQUIRED_ARRAY_KEYS) {
    if (!Array.isArray(value[key])) {
      return false;
    }
  }

  if (!isObject(value.club)) {
    return false;
  }

  for (const key of DATA_KEYS) {
    if (
      key in value &&
      key !== "club" &&
      !Array.isArray(value[key])
    ) {
      return false;
    }
  }

  if (bodySize(value) > MAX_DATA_SIZE) {
    return false;
  }

  return true;
}

function validDataValue(
  key: DataKey,
  value: unknown
): boolean {
  if (key === "club") {
    return isObject(value);
  }

  return Array.isArray(value);
}

/* =========================================================
   DATA PRIVACY
========================================================= */

function sanitizePlayer(
  raw: unknown,
  ownPlayer: boolean
): unknown {
  if (!isObject(raw)) return raw;

  if (ownPlayer) {
    return raw;
  }

  const {
    phone: _phone,
    birthDate: _birthDate,
    notes: _notes,
    ...publicPlayer
  } = raw;

  return publicPlayer;
}

function visibleData(
  data: AppData,
  user: SafeUser
): AppData {
  const result = structuredClone(data);

  // Staff and owner receive the complete authorized dataset.
  if (isPrivileged(user)) {
    return result;
  }

  // Every team member can see the public roster.
  result.players = result.players.map(raw => {
    const ownPlayer =
      isObject(raw) &&
      typeof user.playerId === "string" &&
      raw.id === user.playerId;

    return sanitizePlayer(raw, ownPlayer);
  });

  // Financial and equipment records are private.
  if (user.role === "player") {
    result.payments = result.payments.filter(raw =>
      isObject(raw) &&
      raw.playerId === user.playerId
    );

    result.equipment = result.equipment.filter(raw =>
      isObject(raw) &&
      raw.playerId === user.playerId
    );
  } else {
    result.payments = [];
    result.equipment = [];
  }

  return result;
}

/* =========================================================
   AUTHENTICATION
========================================================= */

export class ChatRoom {
  constructor(
    private state: DurableObjectState,
    private env: Env
  ) {}

  private async authenticate(
    token: string
  ): Promise<SafeUser | null> {
    if (!token || token.length > 200) {
      return null;
    }

    const record = await this.state.storage.get<
      SessionRecord | SafeUser
    >(`session:${token}`);

    if (!record) return null;

    if (
      "user" in record &&
      "expiresAt" in record
    ) {
      if (
        typeof record.expiresAt !== "number" ||
        record.expiresAt <= Date.now()
      ) {
        await this.state.storage.delete(
          `session:${token}`
        );

        return null;
      }

      if (!isSafeUser(record.user)) {
        return null;
      }

      return record.user;
    }

    // Compatibility with old session records.
    if (isSafeUser(record)) {
      return record;
    }

    return null;
  }

  private async login(
    request: Request
  ): Promise<Response> {
    let body: {
      name?: string;
      pin?: string;
    };

    try {
      body = await request.json();
    } catch {
      return json(
        { error: "درخواست نامعتبر است." },
        400
      );
    }

    const name = normalizeName(
      String(body.name ?? "")
    );

    const pin = String(body.pin ?? "");

    if (
      !name ||
      name.length > 100 ||
      !/^\d{4}$/.test(pin)
    ) {
      return json(
        { error: "نام یا رمز ورود معتبر نیست." },
        400
      );
    }

    const rateKey = `login-rate:${name}`;
    const rate =
      await this.state.storage.get<RateRecord>(
        rateKey
      );

    const now = Date.now();

    if (
      rate &&
      rate.resetAt > now &&
      rate.count >= MAX_LOGIN_ATTEMPTS
    ) {
      return json(
        {
          error:
            "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید."
        },
        429
      );
    }

    const user = users.find(item =>
      normalizeName(item.name) === name &&
      item.pin === pin
    );

    if (!user) {
      const next: RateRecord =
        rate && rate.resetAt > now
          ? {
              count: rate.count + 1,
              resetAt: rate.resetAt
            }
          : {
              count: 1,
              resetAt: now + LOGIN_WINDOW
            };

      await this.state.storage.put(
        rateKey,
        next
      );

      return json(
        {
          error: "نام کاربری یا رمز ورود اشتباه است."
        },
        401
      );
    }

    await this.state.storage.delete(rateKey);

    const token = crypto.randomUUID();
    const publicUser = safeUser(user);

    await this.state.storage.put(
      `session:${token}`,
      {
        user: publicUser,
        expiresAt: now + SESSION_TTL
      } satisfies SessionRecord
    );

    return json({
      user: publicUser,
      token
    });
  }

  private async logout(
    request: Request,
    url: URL
  ): Promise<Response> {
    const token = getToken(request, url);

    if (token) {
      await this.state.storage.delete(
        `session:${token}`
      );

      for (const socket of this.state.getWebSockets()) {
        const attachment =
          socket.deserializeAttachment() as
            | SocketAttachment
            | SafeUser
            | null;

        if (
          attachment &&
          "token" in attachment &&
          attachment.token === token
        ) {
          try {
            socket.close(1000, "Session ended");
          } catch {
            // Already closed.
          }
        }
      }
    }

    return json({ success: true });
  }

  /* =======================================================
     REVISION MANAGEMENT
  ======================================================= */

  private async revision(): Promise<number> {
    const value =
      await this.state.storage.get<number>(
        REVISION_KEY
      );

    return validRevision(value) ? value : 0;
  }

  private async getData(
    user: SafeUser
  ): Promise<Response> {
    const data =
      await this.state.storage.get<AppData>(
        DATA_KEY
      );

    const revision = await this.revision();

    return json({
      data: data
        ? visibleData(data, user)
        : null,
      revision
    });
  }

  private conflictResponse(
    data: AppData,
    revision: number,
    user: SafeUser
  ): Response {
    return json(
      {
        error:
          "اطلاعات توسط کاربر دیگری تغییر کرده است. ابتدا دوباره همگام‌سازی کنید.",
        conflict: true,
        data: visibleData(data, user),
        revision
      },
      409
    );
  }

  private async sendDataUpdate(
    revision: number,
    user: SafeUser
  ): Promise<void> {
    await this.broadcast({
      type: "data_updated",
      revision,
      updatedBy: user.name,
      updatedAt: new Date().toISOString()
    });
  }

  /* =======================================================
     INITIAL DATA BOOTSTRAP
  ======================================================= */

  private async bootstrapData(
    request: Request,
    user: SafeUser
  ): Promise<Response> {
    if (!isPrivileged(user)) {
      return json(
        {
          error:
            "اجازه مقداردهی اولیه اطلاعات را ندارید."
        },
        403
      );
    }

    let body: {
      data?: unknown;
      version?: number;
    };

    try {
      body = await request.json();
    } catch {
      return json(
        { error: "اطلاعات ارسالی معتبر نیست." },
        400
      );
    }

    if (!validAppData(body.data)) {
      return json(
        {
          error:
            "ساختار اطلاعات باشگاه معتبر نیست."
        },
        400
      );
    }

    const result =
      await this.state.storage.transaction(
        async transaction => {
          const existing =
            await transaction.get<AppData>(
              DATA_KEY
            );

          if (existing) {
            return {
              created: false,
              data: existing,
              revision:
                await transaction.get<number>(
                  REVISION_KEY
                ) ?? 0
            };
          }

          const revision = 1;

          await transaction.put(
            DATA_KEY,
            body.data as AppData
          );

          await transaction.put(
            REVISION_KEY,
            revision
          );

          return {
            created: true,
            data: body.data as AppData,
            revision
          };
        }
      );

    if (result.created) {
      await this.sendDataUpdate(
        result.revision,
        user
      );
    }

    return json({
      data: visibleData(result.data, user),
      revision: result.revision,
      created: result.created
    });
  }

  /* =======================================================
     PARTIAL DATA UPDATE
  ======================================================= */

  private async updateOneData(
    request: Request,
    user: SafeUser
  ): Promise<Response> {
    let body: {
      key?: string;
      value?: unknown;
      revision?: number;
    };

    try {
      body = await request.json();
    } catch {
      return json(
        { error: "درخواست نامعتبر است." },
        400
      );
    }

    if (
      typeof body.key !== "string" ||
      !DATA_KEYS.includes(body.key as DataKey)
    ) {
      return json(
        { error: "بخش درخواستی معتبر نیست." },
        400
      );
    }

    const key = body.key as DataKey;

    if (!canEditData(user, key)) {
      return json(
        {
          error:
            "برای تغییر این بخش دسترسی ندارید."
        },
        403
      );
    }

    if (!validDataValue(key, body.value)) {
      return json(
        {
          error:
            "ساختار اطلاعات ارسالی معتبر نیست."
        },
        400
      );
    }

    if (!validRevision(body.revision)) {
      return json(
        {
          error:
            "شماره نسخه اطلاعات معتبر نیست."
        },
        400
      );
    }

    const result =
      await this.state.storage.transaction(
        async transaction => {
          const current =
            await transaction.get<AppData>(
              DATA_KEY
            );

          const currentRevision =
            await transaction.get<number>(
              REVISION_KEY
            ) ?? 0;

          if (!current) {
            return {
              error:
                "اطلاعات باشگاه هنوز مقداردهی اولیه نشده است."
            };
          }

          if (
            body.revision !== currentRevision
          ) {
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

          if (!validAppData(updated)) {
            return {
              error:
                "ساختار اطلاعات نهایی معتبر نیست."
            };
          }

          const nextRevision =
            currentRevision + 1;

          await transaction.put(
            DATA_KEY,
            updated
          );

          await transaction.put(
            REVISION_KEY,
            nextRevision
          );

          return {
            data: updated,
            revision: nextRevision
          };
        }
      );

    if ("error" in result) {
      return json(
        { error: result.error },
        409
      );
    }

    if ("conflict" in result) {
      return this.conflictResponse(
        result.data,
        result.revision,
        user
      );
    }

    await this.sendDataUpdate(
      result.revision,
      user
    );

    return json({
      data: visibleData(result.data, user),
      revision: result.revision
    });
  }

  /* =======================================================
     FULL DATA REPLACEMENT
  ======================================================= */

  private async replaceData(
    request: Request,
    user: SafeUser
  ): Promise<Response> {
    if (!isPrivileged(user)) {
      return json(
        {
          error:
            "فقط مالک، مدیر یا مربی مجاز به بازیابی کامل اطلاعات است."
        },
        403
      );
    }

    let body: {
      data?: unknown;
      revision?: number;
      version?: number;
    };

    try {
      body = await request.json();
    } catch {
      return json(
        { error: "درخواست نامعتبر است." },
        400
      );
    }

    if (!validAppData(body.data)) {
      return json(
        {
          error:
            "ساختار فایل پشتیبان معتبر نیست."
        },
        400
      );
    }

    if (!validRevision(body.revision)) {
      return json(
        {
          error:
            "شماره نسخه برای جایگزینی اطلاعات الزامی است."
        },
        400
      );
    }

    const result =
      await this.state.storage.transaction(
        async transaction => {
          const current =
            await transaction.get<AppData>(
              DATA_KEY
            );

          const currentRevision =
            await transaction.get<number>(
              REVISION_KEY
            ) ?? 0;

          if (!current) {
            return {
              error:
                "اطلاعات اولیه باشگاه ثبت نشده است."
            };
          }

          if (
            body.revision !== currentRevision
          ) {
            return {
              conflict: true,
              data: current,
              revision: currentRevision
            };
          }

          const nextRevision =
            currentRevision + 1;

          await transaction.put(
            DATA_KEY,
            body.data as AppData
          );

          await transaction.put(
            REVISION_KEY,
            nextRevision
          );

          return {
            revision: nextRevision,
            data: body.data as AppData
          };
        }
      );

    if ("error" in result) {
      return json(
        { error: result.error },
        409
      );
    }

    if ("conflict" in result) {
      return this.conflictResponse(
        result.data,
        result.revision,
        user
      );
    }

    await this.sendDataUpdate(
      result.revision,
      user
    );

    return json({
      success: true,
      data: visibleData(result.data, user),
      revision: result.revision
    });
  }

  /* =======================================================
     MESSAGE STORAGE
  ======================================================= */

  private async history(): Promise<Message[]> {
    return (
      await this.state.storage.get<Message[]>(
        MESSAGE_KEY
      )
    ) ?? [];
  }

  private async broadcast(
    payload: unknown
  ): Promise<void> {
    const encoded = JSON.stringify(payload);

    for (const socket of this.state.getWebSockets()) {
      try {
        socket.send(encoded);
      } catch {
        // Other connected users remain unaffected.
      }
    }
  }

  private async authenticateSocket(
    socket: WebSocket
  ): Promise<SafeUser | null> {
    const attachment =
      socket.deserializeAttachment() as
        | SocketAttachment
        | SafeUser
        | null;

    if (!attachment) return null;

    // New socket format: revalidate the session.
    if (
      "user" in attachment &&
      "token" in attachment
    ) {
      const current = await this.authenticate(
        attachment.token
      );

      if (!current) return null;

      return current;
    }

    // Compatibility for old socket attachments.
    if (isSafeUser(attachment)) {
      return attachment;
    }

    return null;
  }

  /* =======================================================
     MESSAGE RATE LIMIT
  ======================================================= */

  private async allowMessage(
    userId: string
  ): Promise<boolean> {
    const key = `message-rate:${userId}`;

    const now = Date.now();

    const current =
      await this.state.storage.get<RateRecord>(
        key
      );

    if (
      !current ||
      current.resetAt <= now
    ) {
      await this.state.storage.put(key, {
        count: 1,
        resetAt: now + MESSAGE_RATE_WINDOW
      } satisfies RateRecord);

      return true;
    }

    if (current.count >= MAX_MESSAGE_RATE) {
      return false;
    }

    await this.state.storage.put(key, {
      count: current.count + 1,
      resetAt: current.resetAt
    } satisfies RateRecord);

    return true;
  }

  /* =======================================================
     MESSAGE ENVELOPE VALIDATION
  ======================================================= */

  private async validateEnvelope(
    text: string,
    user: SafeUser,
    messages: Message[]
  ): Promise<boolean> {
    if (!text.startsWith(PREFIX)) {
      return true;
    }

    let action: Record<string, unknown>;

    try {
      const parsed: unknown = JSON.parse(
        text.slice(PREFIX.length)
      );

      if (!isObject(parsed)) return false;

      action = parsed;
    } catch {
      return false;
    }

    const kind = action.kind;

    const targetId = String(
      action.targetId ?? ""
    );

    const target = messages.find(
      message => message.id === targetId
    );

    if (kind === "message") {
      return (
        typeof action.text === "string" &&
        action.text.trim().length > 0 &&
        action.text.length <= 1100 &&
        (
          action.font === undefined ||
          [
            "inherit",
            "Tahoma",
            "Arial",
            "serif",
            "monospace"
          ].includes(String(action.font))
        ) &&
        (
          action.replyTo === undefined ||
          (
            typeof action.replyTo === "string" &&
            messages.some(
              message =>
                message.id === action.replyTo
            )
          )
        )
      );
    }

    if (kind === "edit") {
      return (
        !!target &&
        target.senderId === user.id &&
        typeof action.text === "string" &&
        action.text.trim().length > 0 &&
        action.text.length <= 1100
      );
    }

    if (kind === "delete") {
      return (
        !!target &&
        (
          target.senderId === user.id ||
          isPrivileged(user)
        )
      );
    }

    if (kind === "reaction") {
      return (
        !!target &&
        REACTIONS.includes(String(action.emoji))
      );
    }

    if (kind === "poll") {
      const options = action.options;

      return (
        typeof action.question === "string" &&
        action.question.trim().length > 0 &&
        action.question.length <= 200 &&
        Array.isArray(options) &&
        options.length >= 2 &&
        options.length <= 6 &&
        options.every(option =>
          typeof option === "string" &&
          option.trim().length > 0 &&
          option.length <= 80
        )
      );
    }

    if (kind === "vote") {
      if (
        !target ||
        !Number.isInteger(action.option)
      ) {
        return false;
      }

      try {
        const envelope = target.text.startsWith(PREFIX)
          ? JSON.parse(
              target.text.slice(PREFIX.length)
            ) as {
              kind?: string;
              options?: unknown[];
            }
          : null;

        return (
          envelope?.kind === "poll" &&
          Array.isArray(envelope.options) &&
          Number(action.option) >= 0 &&
          Number(action.option) <
            envelope.options.length
        );
      } catch {
        return false;
      }
    }

    if (kind === "widget") {
      return (
        ["training", "match", "tactic"].includes(
          String(action.widgetType)
        ) &&
        isObject(action.item) &&
        bodySize(action.item) <= 1200
      );
    }

    if (kind === "shiron") {
      return (
        typeof action.query === "string" &&
        action.query.length <= 300 &&
        typeof action.answer === "string" &&
        action.answer.length <= 1100
      );
    }

    return false;
  }

  /* =======================================================
     WEBSOCKET CONNECTION
  ======================================================= */

  private async connectSocket(
    request: Request,
    url: URL
  ): Promise<Response> {
    const token = getToken(request, url);

    const user = await this.authenticate(token);

    if (!user) {
      return json(
        { error: "نشست معتبر نیست." },
        401
      );
    }

    const pair = new WebSocketPair();

    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(
      server,
      [user.id]
    );

    server.serializeAttachment({
      user,
      token
    } satisfies SocketAttachment);

    server.send(
      JSON.stringify({
        type: "history",
        messages: await this.history()
      })
    );

    return new Response(null, {
      status: 101,
      webSocket: client
    } as ResponseInit);
  }

  async webSocketMessage(
    socket: WebSocket,
    raw: string | ArrayBuffer
  ): Promise<void> {
    if (
      typeof raw !== "string" ||
      raw.length > MAX_MESSAGE_LENGTH
    ) {
      return;
    }

    let input: {
      type?: string;
      text?: string;
    };

    try {
      input = JSON.parse(raw);
    } catch {
      return;
    }

    if (
      input.type !== "message" ||
      typeof input.text !== "string" ||
      !input.text.trim() ||
      input.text.length > 1500
    ) {
      return;
    }

    const user = await this.authenticateSocket(
      socket
    );

    if (!user) {
      try {
        socket.close(1008, "Session expired");
      } catch {
        // Already closed.
      }

      return;
    }

    if (!await this.allowMessage(user.id)) {
      socket.send(
        JSON.stringify({
          type: "error",
          message:
            "تعداد پیام‌های شما بیش از حد مجاز است."
        })
      );

      return;
    }

    const messages = await this.history();

    if (
      !await this.validateEnvelope(
        input.text,
        user,
        messages
      )
    ) {
      socket.send(
        JSON.stringify({
          type: "error",
          message:
            "این عملیات معتبر نیست یا اجازه انجام آن را ندارید."
        })
      );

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

  async webSocketClose(
    socket: WebSocket
  ): Promise<void> {
    try {
      socket.close();
    } catch {
      // Already closed.
    }
  }

  async webSocketError(
    socket: WebSocket
  ): Promise<void> {
    try {
      socket.close(1011, "Connection error");
    } catch {
      // Invalid connection.
    }
  }

  /* =======================================================
     HTTP ROUTER
  ======================================================= */

  async fetch(
    request: Request
  ): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (
      path === "/api/login" &&
      request.method === "POST"
    ) {
      return this.login(request);
    }

    if (
      path === "/api/health" &&
      request.method === "GET"
    ) {
      return json({
        ok: true,
        service: "XVR",
        version: APP_VERSION,
        time: new Date().toISOString()
      });
    }

    if (
      path === "/api/version" &&
      request.method === "GET"
    ) {
      return json({
        application: "XVR",
        version: APP_VERSION,
        dataVersion: DATA_VERSION
      });
    }

    if (
      path === "/api/session" &&
      request.method === "GET"
    ) {
      const user = await this.authenticate(
        getToken(request, url)
      );

      return user
        ? json({ user })
        : json(
            { error: "نشست معتبر نیست." },
            401
          );
    }

    if (
      path === "/api/logout" &&
      request.method === "POST"
    ) {
      return this.logout(request, url);
    }

    if (
      path === "/api/messages" &&
      request.method === "GET"
    ) {
      const user = await this.authenticate(
        getToken(request, url)
      );

      if (!user) {
        return json(
          { error: "نشست معتبر نیست." },
          401
        );
      }

      return json({
        messages: await this.history()
      });
    }

    if (path === "/api/data") {
      const user = await this.authenticate(
        getToken(request, url)
      );

      if (!user) {
        return json(
          { error: "نشست معتبر نیست." },
          401
        );
      }

      if (request.method === "GET") {
        return this.getData(user);
      }

      if (request.method === "POST") {
        return this.bootstrapData(
          request,
          user
        );
      }

      if (request.method === "PATCH") {
        return this.updateOneData(
          request,
          user
        );
      }

      if (request.method === "PUT") {
        return this.replaceData(
          request,
          user
        );
      }

      return json(
        { error: "متد پشتیبانی نمی‌شود." },
        405
      );
    }

    if (
      path === "/ws" &&
      request.headers.get("Upgrade")?.toLowerCase() === "websocket"
    ) {
      return this.connectSocket(request, url);
    }

    return json(
      { error: "مسیر پیدا نشد." },
      404
    );
  }
}

/* =========================================================
   CLOUDFLARE WORKER ENTRY
========================================================= */

export default {
  async fetch(
    request: Request,
    env: Env
  ): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname.startsWith("/api/") ||
      url.pathname === "/ws"
    ) {
      const id = env.CHAT_ROOM.idFromName(
        "verja-public-room"
      );

      const room = env.CHAT_ROOM.get(id);

      return room.fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};
