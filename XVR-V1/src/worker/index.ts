
if (url.pathname === "/ws") {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return json({ error: "درخواست WebSocket معتبر نیست." }, 426);
  }

  const token = url.searchParams.get("token") || "";
  const user = sessions.get(token);

  if (!user) {
    return json({ error: "نشست معتبر نیست." }, 401);
  }

  const id = env.CHAT_ROOM.idFromName("verja-public-room");
  const stub = env.CHAT_ROOM.get(id);

  const headers = new Headers(request.headers);
  headers.set("X-XVR-USER", JSON.stringify({
    id: user.id,
    name: user.name,
    role: user.role
  }));

  const forwardedRequest = new Request(request, {
    headers
  });

  return stub.fetch(forwardedRequest);
}
