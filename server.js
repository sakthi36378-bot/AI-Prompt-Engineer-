/**
 * PromptCraft – optional secure backend (Node 18+, no dependencies).
 *
 * Keeps your API key on the server. The frontend never sees it.
 *
 *   ANTHROPIC_API_KEY=sk-ant-... node server.js
 *   then open http://localhost:3000
 *
 * Without a key the server still serves the site; the frontend stays in demo mode.
 * Optional env: PORT (3000), ANTHROPIC_MODEL (claude-sonnet-4-5)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const KEY = process.env.ANTHROPIC_API_KEY || "";
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
const ROOT = __dirname;
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const ALLOWED = new Set(["index.html", "style.css", "script.js"]);

const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "Content-Type": type, "X-Content-Type-Options": "nosniff" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const readBody = (req, limit = 20000) => new Promise((resolve, reject) => {
  let data = "";
  req.on("data", (c) => { data += c; if (data.length > limit) { reject(new Error("Body too large")); req.destroy(); } });
  req.on("end", () => resolve(data));
  req.on("error", reject);
});

// Very small in-memory rate limit: 20 requests / minute / IP
const hits = new Map();
const limited = (ip) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 20;
};

async function generate({ idea, model, category, style, level }) {
  const system =
    "You are PromptCraft, an expert prompt engineer. Turn the user's rough idea into a high-quality, ready-to-use prompt. " +
    "Respond with ONLY valid JSON (no markdown fences) with keys: role (string), objective (string), context (string), " +
    "requirements (array of strings), constraints (array of strings), format (string), prompt (string: the complete final prompt, " +
    "combining all parts, written to be pasted into the target model). Never include commentary outside the JSON.";
  const user =
    `Rough idea: ${idea}\nTarget AI model: ${model}\nCategory: ${category}\nStyle: ${style}\nDetail level: ${level}\n` +
    (model === "Claude" ? "Use XML-style tags to structure the final prompt." : "Use Markdown headings to structure the final prompt.");

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 2000, system, messages: [{ role: "user", content: user }] }),
  });
  if (!r.ok) throw new Error(`Upstream ${r.status}`);
  const j = await r.json();
  const text = (j.content || []).map((b) => b.text || "").join("").trim();
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  return JSON.parse(text.slice(start, end + 1));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, live: !!KEY });

    if (url.pathname === "/api/generate" && req.method === "POST") {
      if (!KEY) return send(res, 503, { error: "No API key configured" });
      if (limited(req.socket.remoteAddress)) return send(res, 429, { error: "Too many requests" });
      const b = JSON.parse(await readBody(req) || "{}");
      const idea = String(b.idea || "").slice(0, 1000).trim();
      if (!idea) return send(res, 400, { error: "idea is required" });
      const out = await generate({
        idea, model: String(b.model || "ChatGPT").slice(0, 40), category: String(b.category || "General Purpose").slice(0, 40),
        style: String(b.style || "Professional").slice(0, 20), level: String(b.level || "Advanced").slice(0, 20),
      });
      return send(res, 200, out);
    }

    // Static files (whitelisted)
    const name = url.pathname === "/" ? "index.html" : path.basename(url.pathname);
    if (ALLOWED.has(name)) {
      const file = path.join(ROOT, name);
      return send(res, 200, fs.readFileSync(file), TYPES[path.extname(name)] || "application/octet-stream");
    }
    send(res, 404, { error: "Not found" });
  } catch (e) {
    console.error(e.message);
    send(res, 500, { error: "Server error" });
  }
}).listen(PORT, () => console.log(`PromptCraft running → http://localhost:${PORT}  (${KEY ? "live AI mode" : "demo mode, no API key"})`));
