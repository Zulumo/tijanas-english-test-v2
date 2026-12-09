// Cloudflare Pages Function -> served at /api
// Needs a KV namespace bound to this Pages project with the variable name: HISTORY

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const cleanName = (s) => String(s || "").trim().replace(/\s+/g, " ");
const str = (s, n) => String(s == null ? "" : s).slice(0, n);
const keyFor = (name) => "user_" + encodeURIComponent(name.toLowerCase());

function cleanEntry(e) {
  if (!e || typeof e !== "object") return null;
  const level = ["A1", "A2", "B1", "B2"].includes(e.level) ? e.level : null;
  const test = Number.isInteger(e.test) && e.test >= 0 && e.test < 12 ? e.test : null;
  const total = Number.isInteger(e.total) && e.total > 0 && e.total <= 100 ? e.total : null;
  const score = Number.isInteger(e.score) && total !== null && e.score >= 0 && e.score <= total ? e.score : null;
  if (!level || test === null || total === null || score === null) return null;
  const topics = {};
  Object.entries(e.topics || {}).slice(0, 20).forEach(([h, v]) => {
    if (Array.isArray(v) && Number.isInteger(v[0]) && Number.isInteger(v[1])) topics[str(h, 200)] = [v[0], v[1]];
  });
  const mistakes = (Array.isArray(e.mistakes) ? e.mistakes : []).slice(0, 100).map((m) => ({
    q: str(m && m.q, 300), given: str(m && m.given, 200), right: str(m && m.right, 200), topic: str(m && m.topic, 200),
  }));
  return { id: str(e.id, 40), ts: Number.isFinite(e.ts) ? e.ts : Date.now(), level, test, score, total, topics, mistakes };
}

export async function onRequest({ request, env }) {
  try {
    if (!env.HISTORY) return json({ error: "KV binding HISTORY is missing" }, 500);
    if (request.method === "GET") {
      const user = cleanName(new URL(request.url).searchParams.get("user"));
      if (!user || user.length > 30) return json({ error: "bad username" }, 400);
      const data = await env.HISTORY.get(keyFor(user), { type: "json" });
      return json({ user, history: (data && data.history) || [] });
    }
    if (request.method === "POST") {
      const body = await request.json();
      const user = cleanName(body.user);
      if (!user || user.length > 30) return json({ error: "bad username" }, 400);
      const entry = cleanEntry(body.entry);
      if (!entry) return json({ error: "bad entry" }, 400);
      const key = keyFor(user);
      const data = (await env.HISTORY.get(key, { type: "json" })) || { history: [] };
      if (!data.history.some((h) => h.id === entry.id)) data.history.push(entry);
      data.history = data.history.slice(-300);
      await env.HISTORY.put(key, JSON.stringify(data));
      return json({ ok: true });
    }
    return json({ error: "method not allowed" }, 405);
  } catch (err) {
    return json({ error: "server error" }, 500);
  }
}
