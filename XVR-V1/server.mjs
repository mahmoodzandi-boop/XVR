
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

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: string;
}

interface StorageLike {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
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

declare const WebSocketPair: {
  new (): {
    0: WebSocket;
    1: ServerWebSocket;
  };
};

// =====================================================
// USERS
// حساب‌های فعلی را از server.mjs در این قسمت قرار بده.
// فقط آبجکت‌های داخل آرایه users را کپی کن.
// =====================================================

const users: User[] = [
  // آبجکت‌های کاربران فعلی XVR را اینجا قرار بده.
];

// =====================================================
// HELPERS
// =====================================================

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function safeUser(user: User): SafeUser {
  const {
    pin: _pin,
    ...safe
  } = user;

  return safe;
}

// =====================================================
// MAIN CLOUDFLARE WORKER
// =====================================================

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // API and WebSocket requests go to one Durable Object.
    if (
      url.pathname.startsWith("/api/") ||
      url.pathname === "/ws"
    ) {
      const id = env.CHAT_ROOM.idFromName("verja-public-room");
      const room = env.CHAT_ROOM.get(id);

      return room.fetch(request);
    }

    // Static frontend.
    return env.ASSETS.fetch(request);
  }
};

// =====================================================
// DURABLE OBJECT: CHAT ROOM
// =====================================================

export class ChatRoom {
  private state: DurableObjectStateLike;
  private sockets = new Set<ServerWebSocket>();

  constructor(
    state: DurableObjectStateLike,
    _env: Env
  ) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // -------------------------------------------------
    // LOGIN
    // -------------------------------------------------

    if (
      request.method === "POST" &&
      url.pathname === "/api/login"
    ) {
      let body: { name?: string; pin?: string };

      try {
        body = await request.json();
      } catch {
        return json({ error: "درخواست ورود نامعتبر است." }, 400);
      }

      const name = String(body.name || "").trim();
      const pin = String(body.pin || "");

      const user = users.find(
        item => item.name === name && item.pin === pin
      );

      if (!user) {
        return json({
          error: "نام کامل یا رمز ورود نادرست است."
        }, 401);
      }

      const token =
        crypto.randomUUID() + crypto.randomUUID();

      const publicUser = safeUser(user);

      await this.state.storage.put(
        `session:${token}`,
        publicUser
      );

      return json({
        user: publicUser,
        token
      });
    }

    // -------------------------------------------------
    // GET MESSAGE HISTORY
    // -------------------------------------------------

    if (
      request.method === "GET" &&
      url.pathname === "/api/messages"
    ) {
      const token = url.searchParams.get("token") || "";

      const user = await this.state.storage.get<SafeUser>(
        `session:${token}`
      );

      if (!user) {
        return json({
          error: "نشست معتبر نیست؛ دوباره وارد شوید."
        }, 401);
      }

      const messages =
        await this.state.storage.get<Message[]>("messages") || [];

      return json({
        messages: messages.slice(-250)
      });
    }

    // -------------------------------------------------
    // WEBSOCKET
    // -------------------------------------------------

    if (url.pathname === "/ws") {
      if (
        request.headers.get("Upgrade")?.toLowerCase() !==
        "websocket"
      ) {
        return json({
          error: "درخواست WebSocket معتبر نیست."
        }, 426);
      }

      const token = url.searchParams.get("token") || "";

      const user = await this.state.storage.get<SafeUser>(
        `session:${token}`
      );

      if (!user) {
        return json({
          error: "نشست معتبر نیست."
        }, 401);
      }

      const pair = new WebSocketPair();

      const client = pair[0];
      const server = pair[1];

      server.accept();
      this.sockets.add(server);

      const messages =
        await this.state.storage.get<Message[]>("messages") || [];

      server.send(JSON.stringify({
        type: "history",
        messages: messages.slice(-250)
      }));

      // Incoming messages.
      server.addEventListener("message", async event => {
        try {
          const body = JSON.parse(String(event.data));

          if (body.type !== "message") {
            return;
          }

          const text = String(body.text || "")
            .trim()
            .slice(0, 1500);

          if (!text) {
            return;
          }

          const currentMessages =
            await this.state.storage.get<Message[]>("messages") || [];

          const item: Message = {
            id: crypto.randomUUID(),
            senderId: user.id,
            senderName: user.name,
            senderRole: user.role,
            text,
            createdAt: new Date().toISOString()
          };

          currentMessages.push(item);

          const updatedMessages =
            currentMessages.slice(-1000);

          await this.state.storage.put(
            "messages",
            updatedMessages
          );

          const packet = JSON.stringify({
            type: "message",
            message: item
          });

          // Broadcast to connected clients.
          for (const socket of this.sockets) {
            try {
              socket.send(packet);
            } catch {
              this.sockets.delete(socket);
            }
          }
        } catch {
          // Ignore invalid message packets.
        }
      });

      server.addEventListener("close", () => {
        this.sockets.delete(server);
      });

      server.addEventListener("error", () => {
        this.sockets.delete(server);
      });

      return new Response(null, {
        status: 101,
        webSocket: client
      } as ResponseInit & { webSocket: WebSocket });
    }

    // -------------------------------------------------
    // UNKNOWN API
    // -------------------------------------------------

    if (url.pathname.startsWith("/api/")) {
      return json({
        error: "مسیر پیدا نشد."
      }, 404);
    }

    return json({
      error: "درخواست نامعتبر است."
    }, 404);
  }
}
