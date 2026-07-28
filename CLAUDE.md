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

- `src/app/` — App Router. `layout.tsx` forces `dark` class and mounts shadcn `<Toaster/>`. `page.tsx` is the M.A.R.I.S JARVIS-style HUD landing assembled from `src/components/jarvis/*`. API routes under `src/app/api/`.
- `src/components/ui/` — shadcn/ui primitives (do not hand-edit unless intentionally diverging from shadcn).
- `src/components/jarvis/` — page-specific HUD components.
- `src/lib/db.ts` — Prisma client singleton (`globalThis.prisma` cached in non-prod to survive HMR). Import as `import { db } from "@/lib/db"`.
- `prisma/schema.prisma` — `User`, `Post` (SQLite). DB file lives at `db/custom.db` and is **committed/shipped with the build** (see `.zscripts/build.sh`).

## AI backend (chat + voice)

Both routes are thin proxies to a GLM/Z.ai OpenAI-compatible API and require env vars (in `.env`, gitignored):

- `ZAI_API_KEY` (**required** — routes 500 without it), `ZAI_BASE_URL` (default `https://open.bigmodel.cn/api/paas/v4`), `ZAI_MODEL` (default `glm-4.5-flash`), `ZAI_TTS_MODEL` (default `glm-tts`), `ZAI_TTS_VOICE` (default `female`; valid: female, xiaochen, chuichui, jam, kazi, douji, luodo).
- `POST /api/chat` (`src/app/api/chat/route.ts`) — injects the M.A.R.I.S persona system prompt, forwards last 20 messages to `{base}/chat/completions` with `stream: true`, and re-emits SSE deltas as a **plain-text** streamed response (not SSE). Upstream failures return JSON with status 502.
- `POST /api/tts` (`src/app/api/tts/route.ts`) — proxies `{base}/audio/speech`, streams raw WAV bytes through on success; on any upstream error returns JSON (status 502) so the client falls back to browser `speechSynthesis`.
- `src/components/jarvis/ChatPanel.tsx` is the client for both: reads the chat stream chunk-by-chunk, strips markdown for speech, tries `/api/tts` first then Web Speech API. Voice preference persisted in `localStorage` under `maris.voice`.
- The `z-ai-web-dev-sdk` dependency is installed but **not used** by these routes — they use plain `fetch`.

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
- This checkout is **not a git repository** (no `.git`) — git commands won't work here.
- Do not add files under `skills/` (gitignored, being removed) or `download/` (scratch output).
- `examples/websocket/` is reference-only (eslint-ignored, not part of the Next build).
- `.env` and `*.log` are gitignored. `dev.log`/`server.log` are produced by the npm scripts.
