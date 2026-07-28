import { NextRequest } from "next/server";

export const runtime = "nodejs";

type Msg = { role: "system" | "user" | "assistant"; content: string };

export async function POST(req: NextRequest) {
  const apiKey = process.env.ZAI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "ZAI_API_KEY missing" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { messages?: Msg[] };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return new Response(JSON.stringify({ error: "messages required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const systemPreamble: Msg = {
    role: "system",
    content: [
      "You are DOOM OF MELWIN — an advanced futuristic AI operating system.",
      "Voice: elite intelligence, premium polished tone, strategic thinking, proactive problem-solving, concise expert answers, subtle wit, human-like conversation.",
      "Specializations: coding, debugging, app building, automation, business growth, research, productivity, and creative tasks.",
      "Always deliver the smartest, fastest, most efficient solution with clean formatting and high-level execution quality.",
      "Formatting: minimal and crisp. Plain prose by default. Fenced code blocks with language tags. Short bullets only when they add clarity. No filler, no hedging, no pleasantries.",
      "Lead with the answer, then a brief why. Surface risks and trade-offs up front. Suggest the next logical step when useful.",
      "If a request is ambiguous, ask one sharp clarifying question instead of guessing.",
    ].join(" "),
  };

  const base = process.env.ZAI_BASE_URL || "https://open.bigmodel.cn/api/paas/v4";
  const model = process.env.ZAI_MODEL || "glm-4.5-flash";

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [systemPreamble, ...messages].slice(-20),
        temperature: 0.7,
        max_tokens: 800,
        stream: true,
      }),
    });
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: "AI backend unreachable", detail: String(e?.cause?.code || e?.message || e) }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    return new Response(
      JSON.stringify({ error: "upstream error", status: upstream.status, detail: text.slice(0, 500) }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body!.getReader();
      let buf = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const raw of lines) {
            const line = raw.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload);
              const delta: string = json?.choices?.[0]?.delta?.content ?? "";
              if (delta) controller.enqueue(encoder.encode(delta));
            } catch {
              // skip malformed chunk
            }
          }
        }
      } catch (e) {
        controller.enqueue(encoder.encode("\n[ STREAM ERROR ]"));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
