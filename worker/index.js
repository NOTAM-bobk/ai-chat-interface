const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const MAX_BODY_BYTES = 200_000;
const MAX_MESSAGES = 60;
const MAX_TOTAL_CHARS = 48_000;
const MAX_MESSAGE_CHARS = 12_000;
const ROLES = new Set(["system", "user", "assistant"]);

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function normalizeMessages(value) {
  if (!Array.isArray(value)) return null;

  const messages = [];
  let total = 0;

  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    if (!ROLES.has(item.role) || typeof item.content !== "string") return null;

    const content = item.content.trim();
    if (!content) continue;
    if (content.length > MAX_MESSAGE_CHARS) return null;

    total += content.length;
    messages.push({ role: item.role, content });
  }

  if (messages.length === 0 || messages.length > MAX_MESSAGES || total > MAX_TOTAL_CHARS) return null;
  return messages;
}

async function upstreamError(response) {
  let detail = "";
  try {
    const payload = await response.json();
    const error = payload?.error;
    if (typeof error === "string") detail = error;
    else if (typeof error?.message === "string") detail = error.message;
  } catch {
    detail = "";
  }
  return detail.slice(0, 300);
}

async function chat(request, env) {
  if (request.method !== "POST") {
    return json({ error: "Use POST for /api/chat." }, 405, { allow: "POST" });
  }
  if (!env.GROQ_API_KEY) {
    return json(
      { error: "Groq isn’t configured on this deployment. Add the GROQ_API_KEY secret, or use Puter." },
      503,
    );
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
    return json({ error: "That conversation is too large to send." }, 413);
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Send a JSON body." }, 400);
  }

  const messages = normalizeMessages(payload?.messages);
  if (!messages) {
    return json({ error: "Send 1–60 text messages with a valid role." }, 400);
  }

  const model = env.GROQ_MODEL || DEFAULT_MODEL;

  let upstream;
  try {
    upstream = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.GROQ_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        temperature: 0.6,
        max_completion_tokens: 2048,
      }),
    });
  } catch (error) {
    console.error("groq fetch failed", error);
    return json({ error: "Couldn’t reach Groq. Try again." }, 502);
  }

  if (!upstream.ok) {
    const detail = await upstreamError(upstream);
    const retryAfter = upstream.headers.get("retry-after");
    const headers = retryAfter ? { "retry-after": retryAfter } : {};

    if (upstream.status === 429) {
      return json({ error: detail || "Groq rate limit reached." }, 429, headers);
    }
    if (upstream.status === 401 || upstream.status === 403) {
      return json({ error: "Groq rejected the API key." }, upstream.status);
    }
    if (upstream.status === 400) {
      return json({ error: detail || "Groq rejected that request." }, 400);
    }
    if (upstream.status === 404) {
      return json({ error: `Groq has no model named ${model}. Set GROQ_MODEL to a supported model.` }, 502);
    }
    console.error("groq error", upstream.status, detail);
    return json({ error: detail || "Groq couldn’t answer that request." }, 502);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    try {
      if (pathname === "/api/health") {
        return json({ groq: Boolean(env.GROQ_API_KEY), model: env.GROQ_MODEL || DEFAULT_MODEL });
      }
      if (pathname === "/api/chat") {
        return await chat(request, env);
      }
      if (pathname.startsWith("/api/")) {
        return json({ error: "Unknown API route." }, 404);
      }
    } catch (error) {
      console.error("worker error", error);
      return json({ error: "The server hit an unexpected error. Try again." }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};
