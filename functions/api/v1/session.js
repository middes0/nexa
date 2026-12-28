import { issueDeviceToken, verifyPairingCode } from "./_shared/auth.js";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Pragma": "no-cache"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...HEADERS,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }

  const pairingCode = typeof body?.pairing_code === "string" ? body.pairing_code.trim() : "";
  if (!await verifyPairingCode(pairingCode, env)) {
    return json({ error: "Código de pareamento inválido." }, 401);
  }

  try {
    return json(await issueDeviceToken(env));
  } catch (error) {
    return json({ error: error?.message || "Não foi possível criar a sessão." }, 503);
  }
}
