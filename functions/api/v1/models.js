function readBearer(request) {
  const value = request.headers.get("Authorization") || "";
  const match = value.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

export async function onRequestGet({ request, env }) {
  if (!env.NEXA_MOBILE_TOKEN || readBearer(request) !== env.NEXA_MOBILE_TOKEN) {
    return new Response(JSON.stringify({ error: "Não autorizado." }), {
      status: 401,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  return new Response(JSON.stringify({
    object: "list",
    data: [{
      id: "nexa",
      object: "model",
      created: 0,
      owned_by: "middes0"
    }]
  }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
