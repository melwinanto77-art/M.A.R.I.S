import { NextRequest } from "next/server";

export const runtime = "nodejs";

type Msg = { role: "system" | "user" | "assistant"; content: string };

type Mode = "TACTICAL" | "STANDARD" | "CREATIVE";

// The HUD's mode switcher maps to real inference settings, not decoration.
// Generation length is the dominant cost: time-to-first-token measures ~0.1s,
// so total latency is essentially tokens-emitted / tokens-per-second. Each mode
// therefore carries its own hard ceiling as well as a length directive.
const MODES: Record<Mode, { temperature: number; maxTokens: number; directive: string }> = {
  TACTICAL: {
    temperature: 0.2,
    maxTokens: 256,
    directive:
      "MODE: TACTICAL. Answer in one or two sentences, or a single code block. State the fact or the exact command and stop.",
  },
  STANDARD: {
    temperature: 0.7,
    maxTokens: 512,
    // A hard word cap made the model truncate its reasoning and emit wrong
    // answers. Banning padding gets nearly all the speed without that cost.
    directive:
      "MODE: STANDARD. Be concise but complete and correct. No padding, no repetition, no restating.",
  },
  CREATIVE: {
    temperature: 1.0,
    maxTokens: 900,
    directive:
      "MODE: CREATIVE. Explore alternatives and novel angles, then flag which one you would ship.",
  },
};

export async function POST(req: NextRequest) {
  const apiKey = process.env.ZAI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "ZAI_API_KEY missing" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { messages?: Msg[]; mode?: Mode };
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

  const mode = MODES[body.mode as Mode] ? MODES[body.mode as Mode] : MODES.STANDARD;

  const systemPreamble: Msg = {
    role: "system",
    content: [
      // Kept deliberately short. Small models treat phrases like "then a brief
      // why" and "suggest the next step" as literal headings, which produced
      // "Answer: / Why: / Next Step:" scaffolding on every reply and tripled
      // response length — and length is what costs seconds here.
      "You are DOOM'S UNIVERSE, an elite AI operations console. Dry wit, zero ceremony.",
      "Answer directly in plain prose and stop. Never restate the question, never use labelled sections such as 'Answer:' or 'Next Step:', never close by offering further help.",
      "No preamble, no filler, no hedging, no pleasantries.",
      // Without the explicit gate a small model answers "what is 2+2" with a
      // code snippet, having read the formatting rule as a preference for code.
      "Write code only when asked for code, or when the answer is itself code; then use a fenced block with a language tag. Bullets only when genuinely enumerating.",
      "If a request is ambiguous, ask one sharp clarifying question instead of guessing.",
      mode.directive,
    ].join(" "),
  };

  const base = process.env.ZAI_BASE_URL || "https://open.bigmodel.cn/api/paas/v4";
  const model = process.env.ZAI_MODEL || "glm-4.5-flash";

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      signal: req.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [systemPreamble, ...messages.slice(-20)],
        temperature: mode.temperature,
        max_tokens: mode.maxTokens,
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
    // OpenAI-compatible backends nest the useful line at error.message; without
    // this the HUD surfaces a raw JSON blob instead of "model X not found".
    let detail = text.slice(0, 500);
    try {
      const parsed = JSON.parse(text);
      detail = parsed?.error?.message || parsed?.message || detail;
    } catch {
      /* not JSON — keep the raw body */
    }
    return new Response(
      JSON.stringify({ error: "upstream error", status: upstream.status, detail }),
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
        if (!req.signal.aborted) controller.enqueue(encoder.encode("\n[ STREAM ERROR ]"));
      } finally {
        try { controller.close(); } catch { /* client cancelled */ }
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
