
interface Env {
  CHAT_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
}

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: string;
}

export class ChatRoom {
  state: DurableObjectState;
  sessions = new Set<WebSocket>();

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/history") {
      const messages =
        (await this.state.storage.get<Message[]>("messages")) || [];
      return Response.json({ messages: messages.slice(-250) });
    }

    if (url.pathname === "/ws") {
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];

      server.accept();
      this.sessions.add(server);

      const messages =
        (await this.state.storage.get<Message[]>("messages")) || [];

      server.send(JSON.stringify({ type: "history", messages: messages.slice(-250) }));

      server.addEventListener("message", async (event) => {
        try {
          const body = JSON.parse(String(event.data));
          if (body.type !== "message") return;

          const text = String(body.text || "").trim().slice(0, 1500);
          if (!text) return;

          const user = JSON.parse(
            request.headers.get("X-XVR-USER") || "{}"
          );

          const message: Message = {
            id: crypto.randomUUID(),
            senderId: user.id,
            senderName: user.name,
            senderRole: user.role,
            text,
            createdAt: new Date().toISOString(),
          };

          const messages =
            (await this.state.storage.get<Message[]>("messages")) || [];

          messages.push(message);
          const saved = messages.slice(-1000);

          await this.state.storage.put("messages", saved);

          const packet = JSON.stringify({
            type: "message",
            message,
          });

          for (const socket of this.sessions) {
            try {
              socket.send(packet);
            } catch {
              this.sessions.delete(socket);
            }
          }
        } catch {}
      });

      server.addEventListener("close", () => this.sessions.delete(server));
      server.addEventListener("error", () => this.sessions.delete(server));

      return new Response(null, {
        status: 101,
        webSocket: client,
      } as any);
    }

    return new Response("Not Found", { status: 404 });
  }
}

const USERS = [
  { id: "p01", name: "امیرعلی رضاییان", role: "captain", playerId: "p01", nickname: "بست پلیر", captainRank: 2, pin: "5831" },
  { id: "p02", name: "سامیار زندی", role: "admin", playerId: "p02", nickname: "تانک مرکز", captainRank: 1, pin: "7462" },
  { id: "p03", name: "حسام قربانی", role: "captain", playerId: "p03", nickname: "موشک‌زن", captainRank: 3, pin: "3916" },
  { id: "p04", name: "احسان قربانی", role: "player", playerId: "p04", nickname: "نیم‌وجبی جادویی", pin: "8254" },
  { id: "p05", name: "علیرضا داداش‌پور", role: "player", playerId: "p05", nickname: "غول دفاع", pin: "6149" },
  { id: "p06", name: "یاسین همراهی", role: "player", playerId: "p06", nickname: "ستاره کوچک", pin: "2758" },
  { id: "p07", name: "امیررضا کردورکانه", role: "player", playerId: "p07", nickname: "پدافند کوچولو", pin: "9362" },
  { id: "p08", name: "حسام کردورکانه", role: "player", playerId: "p08", nickname: "باتجربه قوی", pin: "4827" },
  { id: "p09", name: "پویان ظرافتی", role: "player", playerId: "p09", nickname: "فرفره طلایی", pin: "7315" },
  { id: "p10", name: "پارسا ظرافتی", role: "player", playerId: "p10", nickname: "دینامیت", pin: "6043" },
  { id: "p11", name: "مهدی لطفی", role: "player", playerId: "p11", nickname: "دیوار خاموش", pin: "2486" },
  { id: "p12", name: "مبین محمدی", role: "player", playerId: "p12", nickname: "ستاره کوچولو", pin: "9153" },
  { id: "p13", name: "سامیار جواهری", role: "player", playerId: "p13", nickname: "پرحرف کوچیک", pin: "5728" },
  { id: "p14", name: "ارسلان ترکاشوند", role: "player", playerId: "p14", nickname: "سنگر دفاعی", pin: "8361" },
  { id: "p15", name: "محمدمهدی احمدی", role: "player", playerId: "p15", nickname: "شاه‌مهره", pin: "4295" },
  { id: "p16", name: "امیررضا رجبی", role: "player", playerId: "p16", nickname: "تخس طلایی", pin: "6832" },
  { id: "p17", name: "محمد علی محمدی", role: "player", playerId: "p17", nickname: "جادوگر چپ‌پا", pin: "1574" },
  { id: "coach-abolfazl", name: "ابوالفضل نصرتی", role: "coach", pin: "9047" }
];

const sessions = new Map<string, typeof USERS[number]>();

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/login" && request.method === "POST") {
      let body: any;
      try {
        body = await request.json();
      } catch {
        return json({ error: "درخواست نامعتبر است." }, 400);
      }

      const user = USERS.find(
        u => u.name === String(body.name || "").trim() &&
             u.pin === String(body.pin || "")
      );

      if (!user) {
        return json({ error: "نام کامل یا رمز ورود نادرست است." }, 401);
      }

      const token = crypto.randomUUID() + crypto.randomUUID();
      sessions.set(token, user);

      const { pin, ...safeUser } = user;
      return json({ user: safeUser, token });
    }

    if (url.pathname === "/api/messages" && request.method === "GET") {
      const token = url.searchParams.get("token") || "";
      const user = sessions.get(token);
      if (!user) return json({ error: "نشست معتبر نیست." }, 401);

      const id = env.CHAT_ROOM.idFromName("verja-public-room");
      const stub = env.CHAT_ROOM.get(id);
      return stub.fetch("https://chat/history");
    }

    if (url.pathname === "/ws") {
      const token = url.searchParams.get("token") || "";
      const user = sessions.get(token);
      if (!user) return json({ error: "نشست معتبر نیست." }, 401);

      const id = env.CHAT_ROOM.idFromName("verja-public-room");
      const stub = env.CHAT_ROOM.get(id);

      const headers = new Headers(request.headers);
      headers.set("X-XVR-USER", JSON.stringify(user));

      return stub.fetch(new Request("https://chat/ws", {
        headers,
      }));
    }

    return env.ASSETS.fetch(request);
  },
};
