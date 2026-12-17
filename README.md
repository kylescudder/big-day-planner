# Big Day Planner

Plan your big day with this site! Guests open their invitation with a unique
code to RSVP, choose their menu and request a song; the couple manage guests
and wedding details at `/guests`.

Built with TanStack Start, React, a tRPC API, Better Auth (see `deploy/README.md`), Drizzle and PostgreSQL, using Bun. Wedding images are stored in Garage, an S3-compatible store, and served by the app.

## Development

```sh
bun install
cp .env.example .env    # then fill in the keys
./start-database.sh
./start-storage.sh      # local Garage for wedding images
bun run db:migrate
bun run dev
```

- `bun run db:generate` creates a migration after changing `src/server/db/schema.ts`.
- `bun run typecheck`, `bun run format:check` and
  `TEST_DATABASE_URL=… TEST_S3_ENDPOINT=http://127.0.0.1:3900 bun run test`
  match CI. Both are required: start a disposable database and
  `./start-storage.sh` (a local Garage) first. Guest emails in these tests go
  to a loopback stand-in for Resend.

## Deployment

Merges to `main` are built, attested and deployed to the self-hosted platform. See
[deploy/README.md](deploy/README.md).

## Self-contained browser tests

Run `bun install --frozen-lockfile`, install Chromium with
`bunx --no-install playwright install chromium`, then run `bun run test:e2e`.
Homebrew PostgreSQL tools (`brew install postgresql@18`) must be on PATH.
The harness creates a temporary local cluster, migrates it, seeds verified
throwaway accounts with random passwords and a sample wedding
(`e2e/wedding.ts`), builds the app, and signs in through the real password
form. Guest emails go to a loopback stand-in for the Resend API and are
recorded in `state/e2e/outbox.jsonl`. It stops and removes the cluster on
completion. No production accounts or stored credentials are needed.

Tests live permanently in `e2e/`. Reports are ignored artifacts. A full run
fails unless every test ran and passed, with at least `MINIMUM_TESTS` in
`e2e/verify-results.ts`; raise it when adding tests. `.only`, `.skip` and
similar are rejected by lint.
`E2E_SKIP_BUILD=1` reuses a current build. `E2E_DATABASE_URL` may name a
disposable local database with the prefix in `e2e/run.ts`; migrations and
fixtures modify that database, so never point it at valuable data.
Passkeys, real email delivery (Resend and Brevo), address lookup and
production are not exercised.
