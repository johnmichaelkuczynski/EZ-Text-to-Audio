# EZ Text to Audio

One-page text-to-speech app using Kokoro-82M on the server's CPU.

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

- UI: `artifacts/read-aloud`; API: `artifacts/api-server`; voice engine: `artifacts/api-server/python/worker.py`; voice list: `artifacts/api-server/src/lib/voices.ts`

## Architecture decisions

- Express spawns one long-lived Python worker; samples are served between chunks of long jobs.
- Jobs and audio are temporary (memory + temp disk), so the app must run as a single instance. The only database use is the public visitor counter.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

- Bright white and light blue only, no dark mode. No external TTS APIs or LLM calls; send text to the model as entered.

## Gotchas

- torch is pinned below 2.10: 2.16 broke spaCy's `torch.jit.script` import.
- Voices are English only, shown in Female and Male groups.
- No sign-in: the user asked for the app to be open to anyone with the link.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
