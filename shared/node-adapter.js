/**
 * Runs the Worker from `worker/index.js` inside a Node serverless function
 * (Vercel). Node hands us `req`/`res`; the Worker speaks the Fetch API, so this
 * adapts one to the other and streams the response back chunk by chunk.
 */

const HOP_BY_HOP = new Set(["connection", "content-encoding", "content-length", "transfer-encoding"]);

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function toHeaders(req) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers ?? {})) {
    if (typeof value === "string") headers.set(name, value);
    else if (Array.isArray(value)) headers.set(name, value.join(", "));
  }
  return headers;
}

async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

export async function serveWithWorker(worker, env, req, res) {
  const host = first(req.headers["x-forwarded-host"]) ?? first(req.headers.host) ?? "localhost";
  const proto = first(req.headers["x-forwarded-proto"]) ?? "https";
  const url = new URL(req.url ?? "/", `${proto}://${host}`);

  let request;
  try {
    request = new Request(url, {
      method: req.method ?? "GET",
      headers: toHeaders(req),
      body: await readBody(req),
    });
  } catch (error) {
    console.error("could not read the request", error);
    res.statusCode = 400;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "Couldn’t read that request." }));
    return;
  }

  let response;
  try {
    response = await worker.fetch(request, env);
  } catch (error) {
    console.error("worker failed", error);
    if (res.headersSent) {
      res.end();
      return;
    }
    res.statusCode = 500;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "The server hit an unexpected error. Try again." }));
    return;
  }

  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key)) res.setHeader(key, value);
  });
  // SSE needs the status line and headers before the first token arrives.
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  if (!response.body) {
    res.end();
    return;
  }

  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } catch (error) {
    console.error("response stream ended early", error);
  } finally {
    res.end();
  }
}
