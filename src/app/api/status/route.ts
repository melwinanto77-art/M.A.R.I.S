import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOOT = Date.now();

/** Keep the panel responsive even when the upstream is unreachable. */
const PROBE_TIMEOUT_MS = 2500;
const MAX_LISTED_MODELS = 40;

/**
 * Ask the upstream which models it can actually serve.
 *
 * Returns `null` when we genuinely don't know (endpoint missing, timeout,
 * unreachable) so the HUD can distinguish "unknown" from "confirmed absent" —
 * reporting a false negative here would be worse than reporting nothing.
 */
async function listModels(base: string, apiKey: string): Promise<string[] | null> {
  try {
    const res = await fetch(`${base}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = await res.json();
    const data = Array.isArray(body?.data) ? body.data : null;
    if (!data) return null;
    return data
      .map((m: any) => String(m?.id ?? ""))
      .filter(Boolean)
      .slice(0, MAX_LISTED_MODELS);
  } catch {
    return null;
  }
}

/**
 * Environment telemetry for the HUD's status panel.
 * Reports which backend is wired up without ever echoing the key itself —
 * only presence, and the upstream *host* (not the full URL with any params).
 */
export async function GET() {
  const base = process.env.ZAI_BASE_URL || "https://open.bigmodel.cn/api/paas/v4";

  let host = "unresolved";
  try {
    host = new URL(base).host;
  } catch {
    /* malformed ZAI_BASE_URL — surfaced as "unresolved" in the HUD */
  }

  const apiKey = process.env.ZAI_API_KEY;
  const hasKey = Boolean(apiKey);
  const model = process.env.ZAI_MODEL || "glm-4.5-flash";

  const models = hasKey ? await listModels(base, apiKey!) : null;
  const modelAvailable = models === null ? null : models.includes(model);

  return NextResponse.json(
    {
      ok: hasKey && modelAvailable !== false,
      hasKey,
      host,
      model,
      /** true = servable, false = upstream reachable but model absent, null = unknown. */
      modelAvailable,
      models: models ?? [],
      ttsModel: process.env.ZAI_TTS_MODEL || "glm-tts",
      ttsVoice: process.env.ZAI_TTS_VOICE || "female",
      runtime: `node ${process.version}`,
      env: process.env.NODE_ENV ?? "development",
      uptimeMs: Date.now() - BOOT,
      serverTime: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
