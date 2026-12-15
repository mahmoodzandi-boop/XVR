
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

interface Env {
  CHAT_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
}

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
  return Response.json(data, { status });
}

function normalizeName(value: string): string {
  return value.trim().normalize("NFC");
}

export class ChatRoom {
  constructor(
    private state: DurableObjectState,
    private env: Env
  ) {}

  private async authenticate(token: string): Promise<SafeUser | null> {
    if (!token) return null;
    return await this.state.storage.get<SafeUser>(`session:${token}`) ?? null;
  }

  private async history(): Promise<Message[]> {
    return await this.state.storage.get<Message[]>("messages") ?? [];
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/login" && request.method === "POST") {
      let body: { name?: string; pin?: string };

      try {
        body = await request.json();
      } catch {
        return json({ error: "درخواست نامعتبر است." }, 400);
      }

      const name = normalizeName(String(body.name ?? ""));
      const pin = String(body.pin ?? "");

      const user = users.find(
        item =>
          normalizeName(item.name) === name &&
          item.pin === pin
      );

      if (!user) {
        return json({ error: "نام کاربری یا رمز ورود اشتباه است." }, 401);
      }

      const token = crypto.randomUUID();
      const publicUser = safeUser(user);

      await this.state.storage.put(`session:${token}`, publicUser);

      return json({
        user: publicUser,
        token
      });
    }

    if (path === "/api/messages" && request.method === "GET") {
      const token = url.searchParams.get("token") ?? "";
      const user = await this.authenticate(token);

      if (!user) {
        return json({ error: "نشست معتبر نیست." }, 401);
      }

      return json({ messages: await this.history() });
    }

    if (path === "/ws") {
      const token = url.searchParams.get("token") ?? "";
      const user = await this.authenticate(token);

      if (!user) {
        return json({ error: "نشست معتبر نیست." }, 401);
      }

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

  async webSocketMessage(
    socket: WebSocket,
    raw: string | ArrayBuffer
  ): Promise<void> {
    if (typeof raw !== "string") return;

    let input: { type?: string; text?: string };

    try {
      input = JSON.parse(raw);
    } catch {
      return;
    }

    if (input.type !== "message" || typeof input.text !== "string") {
      return;
    }

    if (!input.text.trim() || input.text.length > 1500) return;

    const user = socket.deserializeAttachment() as SafeUser | null;
    if (!user) return;

    // Validate destructive actions on the server, not only in the UI.
    const marker = "\u2063XVR1:";
    if (input.text.startsWith(marker)) {
      try {
        const action = JSON.parse(input.text.slice(marker.length)) as {kind?: string; targetId?: string};
        if (action.kind === "delete") {
          const history = await this.history();
          const target = history.find(item => item.id === action.targetId);
          if (!target || (target.senderId !== user.id && user.role !== "coach" && user.role !== "admin")) return;
        }
      } catch { return; }
    }

    const message: Message = {
      id: crypto.randomUUID(),
      senderId: user.id,
      senderName: user.name,
      senderRole: user.role,
      text: input.text,
      createdAt: new Date().toISOString()
    };

    const messages = await this.history();
    messages.push(message);

    const savedMessages = messages.slice(-1000);
    await this.state.storage.put("messages", savedMessages);

    const payload = JSON.stringify({
      type: "message",
      message
    });

    for (const client of this.state.getWebSockets()) {
      try {
        client.send(payload);
      } catch {
        // اتصال قطع‌شده؛ پیام برای سایر اعضا ارسال می‌شود.
      }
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
