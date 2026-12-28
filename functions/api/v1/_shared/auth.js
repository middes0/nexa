const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const TOKEN_ISSUER = "nexa";
const TOKEN_AUDIENCE = "nexa-android";

function base64urlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
}

function base64urlDecode(value) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function utf8(value) {
  return new TextEncoder().encode(value);
}

async function signingKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    utf8(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function constantTimeEqual(left, right) {
  const a = utf8(String(left || ""));
  const b = utf8(String(right || ""));
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) difference |= (a[i] || 0) ^ (b[i] || 0);
  return difference === 0;
}

export async function issueDeviceToken(env) {
  if (!env.NEXA_MOBILE_AUTH_SECRET || env.NEXA_MOBILE_AUTH_SECRET.length < 32) {
    throw new Error("NEXA_MOBILE_AUTH_SECRET precisa ter pelo menos 32 caracteres.");
  }
  if (!env.NEXA_MOBILE_USER_ID) throw new Error("NEXA_MOBILE_USER_ID não está configurado.");

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    iss: TOKEN_ISSUER,
    aud: TOKEN_AUDIENCE,
    sub: String(env.NEXA_MOBILE_USER_ID).slice(0, 100),
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
    jti: base64urlEncode(crypto.getRandomValues(new Uint8Array(16)))
  };
  const unsigned = base64urlEncode(utf8(JSON.stringify(header))) + "." +
    base64urlEncode(utf8(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(env.NEXA_MOBILE_AUTH_SECRET), utf8(unsigned));
  return {
    access_token: unsigned + "." + base64urlEncode(new Uint8Array(signature)),
    token_type: "Bearer",
    expires_in: TOKEN_TTL_SECONDS
  };
}

export async function authenticateDeviceRequest(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.slice(0, 7).toLowerCase() === "bearer " ? authorization.slice(7).trim() : "";
  if (!token || !/^[A-Za-z0-9._-]+$/.test(token) ||
      !env.NEXA_MOBILE_AUTH_SECRET || env.NEXA_MOBILE_AUTH_SECRET.length < 32) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1])));
    if (header.alg !== "HS256" || header.typ !== "JWT") return null;
    if (payload.iss !== TOKEN_ISSUER || payload.aud !== TOKEN_AUDIENCE) return null;
    if (typeof payload.sub !== "string" || !payload.sub ||
        payload.sub !== String(env.NEXA_MOBILE_USER_ID || "")) return null;

    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(payload.exp) || payload.exp <= now) return null;
    if (!Number.isInteger(payload.iat) || payload.iat > now + 60 ||
        payload.exp - payload.iat > TOKEN_TTL_SECONDS) return null;
    if (typeof payload.jti !== "string" || payload.jti.length < 16) return null;

    const valid = await crypto.subtle.verify(
      "HMAC",
      await signingKey(env.NEXA_MOBILE_AUTH_SECRET),
      base64urlDecode(parts[2]),
      utf8(parts[0] + "." + parts[1])
    );
    return valid ? { userId: payload.sub, expiresAt: payload.exp } : null;
  } catch {
    return null;
  }
}

export async function verifyPairingCode(supplied, env) {
  const expected = env.NEXA_MOBILE_PAIRING_CODE || "";
  if (expected.length < 24) return false;
  return constantTimeEqual(supplied, expected);
}
