import { onRequestPost as nexaChat } from "../chat.js";
import { authenticateDeviceRequest } from "./_shared/auth.js";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

function readBearer(request) {
  const value = request.headers.get("Authorization") || "";
  const match = value.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function completionStream(content) {
  const encoder = new TextEncoder();
  const id = "chatcmpl-nexa-" + Date.now();
  const created = Math.floor(Date.now() / 1000);

  const stream = new ReadableStream({
    start(controller) {
      const send = data => controller.enqueue(encoder.encode("data: " + JSON.stringify(data) + "\n\n"));
      send({
        id,
        object: "chat.completion.chunk",
        created,
        model: "nexa",
        choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }]
      });
      send({
        id,
        object: "chat.completion.chunk",
        created,
        model: "nexa",
        choices: [{ index: 0, delta: { content }, finish_reason: null }]
      });
      send({
        id,
        object: "chat.completion.chunk",
        created,
        model: "nexa",
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }]
      });
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    }
  });
}

function parseNexaStream(raw) {
  let content = "";
  let model = "nexa";
  const sources = [];

  for (const event of raw.split(/\r?\n\r?\n/)) {
    const line = event.split(/\r?\n/).find(item => item.startsWith("data:"));
    if (!line) continue;

    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;

    let data;
    try {
      data = JSON.parse(payload);
    } catch {
      continue;
    }

    if (data.type === "text" && typeof data.text === "string") {
      content += data.text;
    } else if (data.type === "done") {
      if (typeof data.model === "string") model = data.model;
      if (Array.isArray(data.sources)) sources.push(...data.sources);
    }
  }

  return { content, model, sources };
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...HEADERS,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, X-NEXA-MODE"
    }
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const session = await authenticateDeviceRequest(request, env);
  if (!session) return json({ error: "Sessão inválida ou expirada. Faça o pareamento novamente." }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }

  const userId = session.userId;

  // Never silently discard Buddy's phone tools. The Android tool bridge is a separate,
  // permission-gated integration and is not implemented by this text-only adapter yet.
  const incoming = Array.isArray(body?.messages) ? body.messages : [];
  if ((Array.isArray(body?.tools) && body.tools.length > 0) ||
      incoming.some(message => message?.role === "tool" || Array.isArray(message?.tool_calls))) {
    return json({
      error: "A ponte de ferramentas do Android ainda não está disponível no adaptador NEXA. Use outro provedor para conversas que precisam controlar o telefone."
    }, 501);
  }

  const messages = Array.isArray(body?.messages)
    ? body.messages.slice(-12).map(message => ({
        role: message?.role === "assistant" ? "assistant" : "user",
        content: typeof message?.content === "string" ? message.content.trim().slice(0, 4000) : ""
      })).filter(message => message.content)
    : [];

  if (!messages.length) {
    return json({ error: "A conversa precisa conter ao menos uma mensagem de texto." }, 400);
  }

  const modeHeader = request.headers.get("X-NEXA-MODE") || "medium";
  const mode = ["none", "low", "medium", "high", "maximum"].includes(modeHeader)
    ? modeHeader
    : "medium";

  try {
    const internalRequest = new Request("https://nexa-internal/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, mode, messages })
    });

    const internalResponse = await nexaChat({
      ...context,
      request: internalRequest
    });

    const raw = await internalResponse.text();

    if (!internalResponse.ok) {
      let detail = raw;
      try {
        const parsed = JSON.parse(raw);
        detail = parsed.error || raw;
      } catch {}
      return json({ error: String(detail).slice(0, 1000) }, internalResponse.status);
    }

    const parsed = parseNexaStream(raw);
    if (!parsed.content) {
      return json({ error: "A NEXA não retornou texto para esta solicitação." }, 502);
    }

    if (body?.stream === true) {
      return completionStream(parsed.content);
    }

    return json({
      id: "chatcmpl-nexa",
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: "nexa",
      choices: [{
        index: 0,
        message: { role: "assistant", content: parsed.content },
        finish_reason: "stop"
      }],
      metadata: {
        internal_model: parsed.model,
        sources: parsed.sources
      }
    });
  } catch (error) {
    return json({
      error: error?.message || "Falha ao consultar o cérebro da NEXA."
    }, 502);
  }
}
