export async function onRequest({ request }) {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket upgrade required", { status: 426 });
  }

  const upstream = new Request("https://ais.openwaters.io/v1/stream", request);
  upstream.headers.set(
    "User-Agent",
    "NEXA-GodEyes/1.0 (https://nexa-2.pages.dev)"
  );

  try {
    const response = await fetch(upstream);
    if (response.status !== 101) {
      return new Response("AIS provider refused the WebSocket connection", {
        status: response.status || 502
      });
    }
    return response;
  } catch (error) {
    return new Response("AIS upstream connection failed", { status: 502 });
  }
}
