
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
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

interface StorageLike {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  list<T>(options?: { prefix?: string }): Promise<Map<string, T>>;
}

interface SocketLike extends WebSocket {
  send(data: string): void;
}

interface DurableObjectStateLike {
  storage: StorageLike;
  acceptWebSocket(socket: WebSocket): void;
  getWebSockets(): WebSocket[];
}

interface RoomStub {
  fetch(request: Request): Promise<Response>;
}

interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): RoomStub;
}

interface Env {
  CHAT_ROOM: DurableObjectNamespaceLike;
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

declare const WebSocketPair: {
  new (): { 0: WebSocket; 1: WebSocket };
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

function safeUser(user: User): SafeUser {
  const { pin, ...safe } = user;
  return safe;
}

// کاربران فعلی باشگاه را در این آرایه قرار بده.
// رمز هر کاربر فقط در سمت سرور بررسی می‌شود.
const users: User[] = [
  // نمونه ساختار:
  // {
  //   id: "p01",
  //   name: "نام بازیکن",
  //   nickname: "لقب",
  //   role: "player",
  //   pin: "1234"
  // }
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname.startsWith("/api/") ||
      url.pathname === "/ws"
    ) {
      const id = env.CHAT_ROOM.idFromName("verja-public-room");
      const room = env.CHAT_ROOM.get(id);
      return room.fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};

export class ChatRoom {
  private state: DurableObjectStateLike;

  constructor(state: DurableObjectStateLike, _env: Env) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/login" && request.method === "POST") {
      let body: { name?: string; pin?: string };

      try {
        body = await request.json() as { name?: string; pin?: string };
      } catch {
        return json({ error: "اطلاعات ورود معتبر نیست." }, 400);
      }

      const name = (body.name || "").trim();
      const pin = body.pin || "";

      if (!name || !/^\d{4}$/.test(pin)) {
        return json({ error: "نام یا رمز ورود معتبر نیست." }, 400);
      }

      const user = users.find(
        item =>
          item.name.trim().toLowerCase() === name.toLowerCase() &&
          item.pin === pin
      );

      if (!user) {
        return json({ error: "نام یا رمز عبور اشتباه است." }, 401);
      }

      const token = crypto.randomUUID();

      await this.state.storage.put(
        `session:${token}`,
        safeUser(user)
      );

      return json({
        user: safeUser(user),
        token
      });
    }

    if (path === "/api/logout" && request.method === "POST") {
      const token = this.getToken(request);

      if (token) {
        await this.state.storage.delete(`session:${token}`);
      }

      return json({ success: true });
    }

    if (path === "/api/messages" && request.method === "GET") {
      const user = await this.authenticate(request);

      if (!user) {
        return json({ error: "نشست معتبر نیست." }, 401);
      }

      const messages = await this.state.storage.get<Message[]>("messages") || [];

      return json({
        messages: messages.slice(-250)
      });
    }

    if (path === "/ws") {
      if (
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket"
      ) {
        return json({ error: "درخواست WebSocket معتبر نیست." }, 426);
      }

      const token = url.searchParams.get("token") || "";
      const user = await this.state.storage.get<SafeUser>(
        `session:${token}`
      );

      if (!user) {
        return json({ error: "نشست معتبر نیست." }, 401);
      }

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];

      this.state.acceptWebSocket(server);
      (server as WebSocket & { xvrUser?: SafeUser }).xvrUser = user;
      server.send(JSON.stringify({
        type: "connected",
        user
      }));

      const messages =
        await this.state.storage.get<Message[]>("messages") || [];

      server.send(JSON.stringify({
        type: "history",
        messages: messages.slice(-250)
      }));

      return new Response(null, {
        status: 101,
        webSocket: client
      } as ResponseInit);
    }

    return json({ error: "مسیر موردنظر پیدا نشد." }, 404);
  }

  async webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer
  ): Promise<void> {
    if (typeof message !== "string") return;

    let data: { type?: string; text?: string };

    try {
      data = JSON.parse(message) as {
        type?: string;
        text?: string;
      };
    } catch {
      return;
    }

    if (data.type !== "message") return;

    const text = (data.text || "").trim();

    if (!text || text.length > 3000) return;

    const sockets = this.state.getWebSockets();

    // کاربر فقط از طریق اتصال احرازشده اجازه ارسال پیام دارد.
    const userData = await this.findSocketUser(socket);

    if (!userData) return;

    const newMessage: Message = {
      id: crypto.randomUUID(),
      userId: userData.id,
      userName: userData.name,
      text,
      createdAt: new Date().toISOString()
    };

    const messages =
      await this.state.storage.get<Message[]>("messages") || [];

    messages.push(newMessage);

    await this.state.storage.put(
      "messages",
      messages.slice(-1000)
    );

    const outgoing = JSON.stringify({
      type: "message",
      message: newMessage
    });

    for (const connected of sockets) {
      try {
        connected.send(outgoing);
      } catch {
        // اتصال قطع‌شده نادیده گرفته می‌شود.
      }
    }
  }

  async webSocketClose(
    socket: WebSocket,
    _code: number,
    _reason: string,
    _wasClean: boolean
  ): Promise<void> {
    try {
      socket.close();
    } catch {
      // اتصال قبلاً بسته شده است.
    }
  }

  private getToken(request: Request): string {
    const auth = request.headers.get("Authorization") || "";

    if (auth.startsWith("Bearer ")) {
      return auth.slice(7).trim();
    }

    return "";
  }

  private async authenticate(
    request: Request
  ): Promise<SafeUser | null> {
    const token = this.getToken(request);

    if (!token) return null;

    return await this.state.storage.get<SafeUser>(
      `session:${token}`
    ) || null;
  }

  private async findSocketUser(
    socket: WebSocket
  ): Promise<SafeUser | null> {
    const sockets = this.state.getWebSockets();

    if (!sockets.includes(socket)) return null;

    // هویت اتصال هنگام پذیرش WebSocket در حافظه نگهداری می‌شود.
    const user = (socket as WebSocket & {
      xvrUser?: SafeUser;
    }).xvrUser;

    return user || null;
  }
}
