# EZ Text to Audio

One-page text-to-speech app using ElevenLabs (the user's own key, secret `ELEVENLABS_API_KEY`).

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- UI: `artifacts/read-aloud`; API: `artifacts/api-server`; voices and speech: `artifacts/api-server/src/lib/elevenlabs.ts`; MP3 jobs: `artifacts/api-server/src/lib/jobs.ts`

## Architecture decisions

- The user removed Kokoro and chose ElevenLabs after being told it has content rules (they had asked for uncensored).
- ElevenLabs gets text at normal speed; ffmpeg (MP3) and browser playbackRate (Play) apply speed.
- The only database use is the public visitor counter.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

- Bright white and light blue only, no dark mode. No LLM calls; send text to the model as entered.

## Gotchas

- Play and Generate spend ElevenLabs credits; the app is public.
- No sign-in: the user asked for the app to be open to anyone with the link.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
