import { NextRequest } from "next/server";

export const runtime = "nodejs";

// GLM-TTS proxy. Returns raw audio bytes on success.
// On any upstream failure (e.g. account lacks glm-tts access, code 1211),
// returns JSON { error, code } so the client can fall back to browser speech.
export async function POST(req: NextRequest) {
  const apiKey = process.env.ZAI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "ZAI_API_KEY missing" }, { status: 500 });
  }

  let body: { text?: string; voice?: string; speed?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }

  const text = (body.text ?? "").trim().slice(0, 1200);
  if (!text) {
    return Response.json({ error: "text required" }, { status: 400 });
  }

  const base = process.env.ZAI_BASE_URL || "https://open.bigmodel.cn/api/paas/v4";
  // valid voices: female, xiaochen, chuichui, jam, kazi, douji, luodo
  const voice = body.voice || process.env.ZAI_TTS_VOICE || "female";
  const model = process.env.ZAI_TTS_MODEL || "glm-tts";

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/audio/speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: text,
        voice,
        speed: body.speed ?? 1.0,
        response_format: "wav",
      }),
    });
  } catch (e: any) {
    return Response.json({ fallback: true, error: "network", detail: String(e?.message || e) });
  }

  const ct = upstream.headers.get("content-type") || "";

  // Upstream error -> surface as JSON so client falls back gracefully.
  if (!upstream.ok || ct.includes("application/json")) {
    const detail = await upstream.text().catch(() => "");
    let code: string | undefined;
    try {
      code = JSON.parse(detail)?.error?.code;
    } catch {
      /* not json */
    }
    return Response.json({
      fallback: true,
      error: "tts upstream error",
      status: upstream.status,
      code,
      detail: detail.slice(0, 300),
    });
  }

  // Stream raw audio bytes straight through.
  return new Response(upstream.body, {
    headers: {
      "Content-Type": ct.includes("audio") ? ct : "audio/wav",
      "Cache-Control": "no-store",
    },
  });
}
