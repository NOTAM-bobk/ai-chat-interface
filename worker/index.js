const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const GROQ_MODELS = new Set([
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
]);
const MAX_BODY_BYTES = 12_000_000;
const MAX_MESSAGES = 60;
const MAX_TOTAL_CHARS = 48_000;
const MAX_MESSAGE_CHARS = 12_000;
const MAX_SEARCH_QUERY = 400;
const MAX_RESULTS = 6;
const SEARCH_TIMEOUT_MS = 6_000;
const SEARCH_UA = "AuroraChat/2.1 (AI chat app; +https://github.com/NOTAM-bobk/ai-chat-interface)";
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

/** Accepts both plain text and OpenAI-style content parts, with data-URL images. */
function normalizeContent(content) {
  if (typeof content === "string") {
    const text = content.trim();
    return text ? text : null;
  }
  if (!Array.isArray(content)) return null;

  const parts = [];
  for (const part of content) {
    if (!part || typeof part !== "object") return null;

    if (part.type === "text" && typeof part.text === "string") {
      const text = part.text.trim();
      if (text) parts.push({ type: "text", text });
      continue;
    }
    if (
      part.type === "image_url" &&
      part.image_url &&
      typeof part.image_url.url === "string" &&
      part.image_url.url.startsWith("data:image/")
    ) {
      parts.push({ type: "image_url", image_url: { url: part.image_url.url } });
      continue;
    }
    return null;
  }

  if (parts.length === 0 || parts.length > 12) return null;
  return parts;
}

function contentLength(content) {
  if (typeof content === "string") return content.length;
  return content.reduce((total, part) => total + (part.type === "text" ? part.text.length : 0), 0);
}

function normalizeMessages(value) {
  if (!Array.isArray(value)) return null;

  const messages = [];
  let total = 0;

  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    if (!ROLES.has(item.role)) return null;

    const content = normalizeContent(item.content);
    if (content === null) continue;

    const length = contentLength(content);
    if (length > MAX_MESSAGE_CHARS) return null;

    total += length;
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
    const host = new URL(request.url).host;
    return json(
      { error: `Groq isn’t configured on ${host}. Add the GROQ_API_KEY secret, or use Puter.` },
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

  const requested = typeof payload?.model === "string" ? payload.model : "";
  const fallback = env.GROQ_MODEL || DEFAULT_MODEL;
  const model = GROQ_MODELS.has(requested) ? requested : fallback;

  const temperature =
    typeof payload?.temperature === "number" && payload.temperature >= 0 && payload.temperature <= 2
      ? payload.temperature
      : 0.6;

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
        temperature,
        max_completion_tokens: 4096,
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
      return json({ error: `Groq has no model named ${model}. Pick another model.` }, 502);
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

/* ---------- web search ---------- */

function decodeEntities(text) {
  return String(text ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trim(text, max = 300) {
  const clean = decodeEntities(text);
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function absoluteUrl(value) {
  try {
    const url = new URL(String(value), "https://duckduckgo.com");
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

async function timedFetch(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function tavilySearch(query, env) {
  const response = await timedFetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env.TAVILY_API_KEY}`,
    },
    body: JSON.stringify({ query, max_results: MAX_RESULTS, search_depth: "basic", include_answer: false }),
  });
  if (!response.ok) throw new Error(`Tavily ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data?.results)) return [];
  return data.results
    .filter((item) => typeof item?.url === "string")
    .slice(0, MAX_RESULTS)
    .map((item) => ({
      title: trim(item.title || item.url, 120),
      url: absoluteUrl(item.url),
      snippet: trim(item.content || "", 320),
    }))
    .filter((item) => item.url);
}

/** Keyless: DuckDuckGo's instant-answer API, good for facts and topics. */
async function instantAnswerSearch(query) {
  const response = await timedFetch(
    `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
    { headers: { accept: "application/json", "user-agent": SEARCH_UA } },
  );
  if (!response.ok) throw new Error(`DuckDuckGo ${response.status}`);
  const data = await response.json();

  const results = [];
  if (typeof data?.AbstractText === "string" && data.AbstractText.trim() && data.AbstractURL) {
    results.push({
      title: trim(data.Heading || query, 120),
      url: absoluteUrl(data.AbstractURL),
      snippet: trim(data.AbstractText, 320),
    });
  }

  const topics = [];
  const pushTopic = (topic) => {
    if (!topic || typeof topic !== "object") return;
    if (Array.isArray(topic.Topics)) topic.Topics.forEach(pushTopic);
    else if (typeof topic.FirstURL === "string" && typeof topic.Text === "string") topics.push(topic);
  };
  if (Array.isArray(data?.RelatedTopics)) data.RelatedTopics.forEach(pushTopic);

  for (const topic of topics) {
    if (results.length >= MAX_RESULTS) break;
    results.push({
      title: trim(topic.Text.split(" - ")[0] || topic.Text, 120),
      url: absoluteUrl(topic.FirstURL),
      snippet: trim(topic.Text, 300),
    });
  }

  return results.filter((item) => item.url && item.snippet);
}

/** Keyless fallback: Wikipedia's search API always answers from a Worker. */
async function wikipediaSearch(query) {
  const response = await timedFetch(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${MAX_RESULTS}&format=json`,
    { headers: { accept: "application/json", "user-agent": SEARCH_UA } },
  );
  if (!response.ok) throw new Error(`Wikipedia ${response.status}`);
  const data = await response.json();
  const hits = data?.query?.search;
  if (!Array.isArray(hits)) return [];

  return hits
    .map((hit) => ({
      title: trim(hit.title, 120),
      url: absoluteUrl(`https://en.wikipedia.org/wiki/${encodeURIComponent(String(hit.title).replace(/ /g, "_"))}`),
      snippet: trim(hit.snippet, 300),
    }))
    .filter((item) => item.url && item.snippet);
}

async function search(request, env) {
  if (request.method !== "POST") {
    return json({ error: "Use POST for /api/search." }, 405, { allow: "POST" });
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Send a JSON body." }, 400);
  }

  const query = typeof payload?.query === "string" ? payload.query.replace(/\s+/g, " ").trim() : "";
  if (query.length < 2) return json({ error: "Send a search query." }, 400);
  if (query.length > MAX_SEARCH_QUERY) return json({ error: "That search query is too long." }, 400);

  const attempts = [];
  if (env.TAVILY_API_KEY) attempts.push(["tavily", () => tavilySearch(query, env)]);
  attempts.push(["duckduckgo", () => instantAnswerSearch(query)]);
  attempts.push(["wikipedia", () => wikipediaSearch(query)]);

  for (const [source, run] of attempts) {
    try {
      const results = await run();
      if (results.length > 0) return json({ source, query, results });
    } catch (error) {
      console.error("search failed", source, error);
    }
  }

  return json({ source: "none", query, results: [] });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    try {
      if (pathname === "/api/health") {
        return json({
          groq: Boolean(env.GROQ_API_KEY),
          model: env.GROQ_MODEL || DEFAULT_MODEL,
          search: env.TAVILY_API_KEY ? "tavily" : "keyless",
        });
      }
      if (pathname === "/api/chat") {
        return await chat(request, env);
      }
      if (pathname === "/api/search") {
        return await search(request, env);
      }
    } catch (error) {
      console.error("worker error", error);
      return json({ error: "The server hit an unexpected error. Try again." }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};
