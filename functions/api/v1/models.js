import { authenticateDeviceRequest } from "./_shared/auth.js";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Pragma": "no-cache"
};

export async function onRequestGet({ request, env }) {
  const session = await authenticateDeviceRequest(request, env);
  if (!session) {
    return new Response(JSON.stringify({ error: "Sessão inválida ou expirada." }), {
      status: 401,
      headers: HEADERS
    });
  }

  return new Response(JSON.stringify({
    object: "list",
    data: [{
      id: "nexa",
      object: "model",
      created: 0,
      owned_by: "nexa"
    }]
  }), { headers: HEADERS });
}
