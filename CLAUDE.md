# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Stack

Next.js 16 (App Router, `output: "standalone"`) + React 19 + TypeScript + Tailwind v4 + shadcn/ui (Radix). Prisma + SQLite at `./db/custom.db` (`DATABASE_URL=file:./db/custom.db`). Package manager: **bun**. Path alias `@/*` → `src/*`.

`next.config.ts` sets `typescript.ignoreBuildErrors: true` and `reactStrictMode: false` — type errors do not fail the build, runtime strict-mode double-invocation is off.

## Commands

```bash
bun run dev          # next dev -p 3000, tees to dev.log
bun run build        # next build, then copies .next/static and public into .next/standalone
bun run start        # NODE_ENV=production bun .next/standalone/server.js
bun run lint         # eslint .
bun run db:push      # prisma db push (use after schema.prisma edits — no migration files)
bun run db:generate  # regen prisma client
bun run db:migrate   # prisma migrate dev (only if introducing migration history)
bun run db:reset
```

No test runner configured.

ESLint config (`eslint.config.mjs`) disables most rules incl. `react-hooks/exhaustive-deps`, `no-unused-vars`, `no-explicit-any`. Ignores `examples/**` and `skills`. Lint is mostly a no-op gate — don't rely on it to catch issues.

## Architecture

- `src/app/` — App Router. `layout.tsx` forces `dark` class, loads Inter + JetBrains Mono (`--font-inter` / `--font-jbmono`), and mounts shadcn `<Toaster/>`. `page.tsx` is the JARVIS-style operations console assembled from `src/components/jarvis/*`. API routes under `src/app/api/`.
- `src/components/ui/` — shadcn/ui primitives (do not hand-edit unless intentionally diverging from shadcn).
- `src/components/jarvis/` — the console. See below.
- `src/app/globals.css` — beyond the shadcn tokens, this owns the HUD design system: palette (`--void`/`--obsidian`/`--arc`/`--kinetic`/`--hyper`, exposed as Tailwind `bg-arc`, `text-kinetic`, … via `@theme inline`), the `.glass` panel treatment, `.micro`/`.numeric` type scale, and all keyframes. Add new HUD styling here, not as one-off inline CSS.

### Console architecture

`page.tsx` is a fixed-viewport bento grid at `lg+` (`h-[100dvh] overflow-hidden`, panels scroll internally) that restacks into a normal scrolling document below `lg`.

- `JarvisProvider.tsx` — **the state hub. All chat, voice, metrics, and log state lives here**; every panel is a consumer via `useJarvis()`. Owns the streaming fetch, TTS with browser fallback, Web Speech mic input, file attachment, abort, and inference metrics (TTFT / tok-s / round-trip).
- **Speech is streamed, not deferred.** `splitSpeakable()` pulls complete sentences off the partial stream as it arrives and pushes them to a queue drained by one serial worker, so voice plays *alongside* the text. Three invariants keep it safe: never cut mid-sentence; hold an unterminated ``` fence until it closes (its content is skipped, so reading half of it would be wrong); and every await path must be able to settle — `stopSpeech()` pauses the audio element, and `pause` does not raise `ended`, so `onpause` also resolves, and browser speech carries a timeout because Chrome drops `end` on long utterances. A promise that cannot settle deadlocks the worker and kills all later speech.
- Audio reactivity flows through **refs, not state**: `levelRef`, `spectrumRef` (28 bins), and `pulseRef` are updated by a single rAF loop in the provider and read directly by `NeuralCore` and the dock's spectrum bars. Never convert these to state — they update at 60fps and would re-render the whole console. Real FFT data is used when the TTS audio graph is live; a synthesised spectrum otherwise.
- `NeuralCore.tsx` — the centre-stage particle sphere. Hand-rolled 3D on Canvas 2D (Fibonacci lattice + perspective projection + manual depth sort). **There is no three.js dependency and adding one is not required.** Neural edges are precomputed once at init; recomputing them per frame is O(n²).
- `TopBar` / `LeftRail` / `CenterStage` / `RightRail` / `CommandDock` — the five regions. `HudPrimitives.tsx` provides the shared `Panel` / `Stat` / `Meter` / `Sparkline` / `KV` building blocks; use these rather than styling new cards from scratch.
- Telemetry in `RightRail` is derived from **real** signals (measured latency, context window occupancy, live audio level) — keep it that way rather than adding fabricated numbers.
- The old scrolling-landing components (`HeroSection`, `HUDNavigation`, `CircularProgressRings`, `DataVisualizationPanels`, `SoundwaveModule`, `GeometricCharts`, `SystemLog`, `Footer`, `ChatPanel`) are **still on disk but no longer imported**. `ChatPanel.tsx` was the origin of the logic now in `JarvisProvider`.
- `src/lib/db.ts` — Prisma client singleton (`globalThis.prisma` cached in non-prod to survive HMR). Import as `import { db } from "@/lib/db"`.
- `prisma/schema.prisma` — `User`, `Post` (SQLite). DB file lives at `db/custom.db` and is **committed/shipped with the build** (see `.zscripts/build.sh`).

## AI backend (chat + voice)

The routes are thin proxies to **any** OpenAI-compatible endpoint, configured entirely by env vars (in `.env`, gitignored). The defaults target GLM/Z.ai, but `ZAI_BASE_URL` is routinely pointed at a local Ollama (`http://localhost:11434/v1`) instead — do not assume the upstream is Z.ai; read `.env` or `GET /api/status`.

- `ZAI_API_KEY` (**required** — routes 500 without it, even for a local Ollama that ignores it), `ZAI_BASE_URL` (default `https://open.bigmodel.cn/api/paas/v4`), `ZAI_MODEL` (default `glm-4.5-flash`), `ZAI_TTS_MODEL` (default `glm-tts`), `ZAI_TTS_VOICE` (default `female`; valid: female, xiaochen, chuichui, jam, kazi, douji, luodo).
- `POST /api/chat` (`src/app/api/chat/route.ts`) — injects the "DOOM OF MELWIN" persona system prompt, forwards last 20 messages to `{base}/chat/completions` with `stream: true`, and re-emits SSE deltas as a **plain-text** streamed response (not SSE). Accepts `mode: "TACTICAL" | "STANDARD" | "CREATIVE"`, which maps to a real temperature + an appended directive. Upstream failures return JSON with status 502.
- `POST /api/tts` (`src/app/api/tts/route.ts`) — proxies `{base}/audio/speech`, streams raw WAV bytes through on success; on any upstream error returns **status 200** JSON `{ fallback: true, error, code, ... }` so the client falls back to browser `speechSynthesis` (client must check content-type, not just `res.ok`). An Ollama backend has no `/audio/speech`, so this fallback is the normal path there.
- `GET /api/status` (`src/app/api/status/route.ts`) — environment probe powering the console's status panel. Reports key *presence*, upstream *host*, model names, and runtime. Never add the key itself or a full URL with credentials to this payload. It also probes `{base}/models` (2.5s timeout) and returns `modelAvailable: true | false | null` — **`null` means "unknown"** (endpoint missing/unreachable) and must stay distinguishable from `false` ("upstream reachable, model genuinely absent"), since the HUD only shows a hard error for `false`.
- `src/components/jarvis/JarvisProvider.tsx` is the client for all three. Voice preference persisted in `localStorage` under `maris.voice`, inference mode under `maris.mode`.
- The `z-ai-web-dev-sdk` dependency is installed but **not used** by these routes — they use plain `fetch`.

## Latency

Measured on this checkout against local Ollama. Time-to-first-token is ~0.07s warm, so **total latency is essentially tokens-emitted ÷ tokens-per-second** — response *length* is the cost, not the network or the proxy. Two things dominate, and neither is obvious:

- **Prompt verbosity.** The persona previously said "lead with the answer, then a brief why" and "suggest the next logical step". A 3B model reads those as literal headings and emitted `Answer: / Why: / Next Step:` scaffolding on every reply, tripling length (2006 chars / 9.0s → 993 chars / 3.8s for the same question once removed). When editing the system prompt, treat every instruction as something a small model may render as a section header.
- **Don't fix length with a hard word cap.** Capping STANDARD at "under 80 words" made the model truncate its reasoning and return *wrong* answers (`reversed(s) for s in "hello"` for string reversal; a mangled CAP theorem). Ban padding and scaffolding instead — that captures nearly all the speed at no accuracy cost. Per-mode `maxTokens` in `MODES` is a ceiling for runaway output, not the primary lever.
- Conversation history is **not** a bottleneck — 19 messages of context costs ~0.5s. Don't shrink the window to chase latency.

Ollama-specific, set outside the repo: `OLLAMA_KEEP_ALIVE` (user env var, currently `24h`). Ollama's default unloads the model after 5 minutes, making the next request pay a **5.5s** reload versus 0.05s warm. The OpenAI-compatible `/v1/chat/completions` endpoint **silently ignores** a `keep_alive` field in the request body, so this cannot be fixed from the route. `ollama ps` shows the live `UNTIL` value and GPU split.

## Deploy pipeline (`.zscripts/`)

Production is **not** `bun run start`. The `.zscripts/` shell scripts assemble a tarball:

1. `build.sh` runs from a hardcoded `/home/z/my-project` path, `bun run build`, then builds `mini-services/*` via `mini-services-install.sh` + `mini-services-build.sh`, assembles `/tmp/build_fullstack_$BUILD_ID/` containing `next-service-dist/` (the `.next/standalone` output), `public`, `db/custom.db` (synced via `db:push`), `Caddyfile`, `start.sh`, `mini-services-start.sh`, and tars it.
2. `start.sh` (runtime, inside tarball): launches `next-service-dist/server.js` on `$PORT` (default 3000), launches mini-services in background, then `exec caddy run` as PID 1.
3. `Caddyfile`: Caddy on `:81` reverse-proxies to `localhost:3000` by default; query param `XTransformPort=<port>` redirects to `localhost:<port>` (used for routing to mini-services).
4. `dev.sh`: `bun install` → `bun run db:push` → background `bun run dev` → health-check `localhost:3000` → start each `mini-services/*` that has a `dev` script.

`mini-services/` is currently empty but the harness expects each subdir to have its own `package.json` with `dev`/`build`/`start` scripts. Each mini-service runs as its own bun process behind Caddy port routing.

DB path resolution at runtime: if `DATABASE_URL` is unset, `start.sh` defaults to `file:/app/db/custom.db` and refuses to start if that file is missing — the packaged DB is the source of truth, not a fresh schema.

## Conventions

- `'use client'` is used liberally — the landing page is fully client-side.
- Toasts: use the shadcn `useToast()` hook (`src/hooks/use-toast.ts`); `<Toaster/>` already mounted in root layout.
- This checkout **is a git repository** (branch `main`); despite the M.A.R.I.S name, the app persona/branding is currently "DOOM OF MELWIN".
- Do not add files under `skills/` (gitignored, being removed) or `download/` (scratch output).
- `examples/websocket/` is reference-only (eslint-ignored, not part of the Next build).
- `.env` and `*.log` are gitignored. `dev.log`/`server.log` are produced by the npm scripts.
