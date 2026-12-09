// Cloudflare Pages Function -> served at /transcribe
// Needs a Workers AI binding on this Pages project with the variable name: AI

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export async function onRequestPost({ request, env }) {
  try {
    if (!env.AI) return json({ error: "AI binding is missing" }, 500);
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 1000) return json({ text: "" });
    if (buf.byteLength > 5000000) return json({ error: "recording too long" }, 413);

    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    const out = await env.AI.run("@cf/openai/whisper-large-v3-turbo", {
      audio: btoa(bin),
      language: "en",
    });
    return json({ text: String((out && out.text) || "").trim() });
  } catch (err) {
    return json({ error: "transcription failed" }, 500);
  }
}

export async function onRequest() {
  return json({ error: "method not allowed" }, 405);
}
