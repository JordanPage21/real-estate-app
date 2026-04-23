# Real-estate platform

A multi-tenant web app for real-estate agents — leads CRM, listings, showings, documents, and an AI assistant. Built on Next.js 16, TypeScript, Prisma, Postgres, Auth.js v5, Tailwind, and the Anthropic SDK.

This is **phase 0** (foundation). See `../../.claude/plans/fizzy-pondering-badger.md` for the full roadmap.

## Prerequisites

- Node.js ≥ 20.9 (the scaffold uses Next.js 16; Node 18 is no longer supported)
- A Postgres database — either a free [Neon](https://neon.tech) project (recommended) or local Postgres via Docker

## First-run setup

```bash
cp .env.example .env.local

# Generate a secret for Auth.js and an encryption key.
openssl rand -hex 32   # put into AUTH_SECRET
openssl rand -hex 32   # put into ENCRYPTION_KEY
```

Fill in `DATABASE_URL` and at minimum one auth provider (`AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`, or `RESEND_API_KEY` for email magic links).

```bash
npm run db:generate       # generate Prisma client
npm run db:migrate         # create and apply initial migration
npm run dev
```

Open <http://localhost:3000>. Sign in → create a team → land on the dashboard.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server (Turbopack, default in Next 16) |
| `npm run build` | Production build |
| `npm run start` | Production server |
| `npm run db:generate` | `prisma generate` |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:studio` | Prisma Studio (DB browser) |

## Architecture

```
src/
  app/                     # Next.js App Router
    (app)/                 # authenticated routes
      dashboard/ leads/ properties/ showings/ documents/ assistant/ settings/
    api/                   # route handlers (auth, webhooks, cron, ai/chat)
    login/ onboarding/ accept-invite/  # public routes
  server/
    db.ts                  # Prisma client + tenant-isolation extension
    auth.ts                # Auth.js v5 config
    tenant-context.ts      # AsyncLocalStorage holding the current team/user
    services/              # domain logic (team, leads, showings, docs, ai)
    providers/             # external integrations (real estate, email, sms, storage, calendar)
    ai/                    # Claude tool definitions and prompts
  lib/
    acl.ts                 # requireSession, requireRole, withTenant
    crypto.ts              # AES-GCM helpers for integration secrets
    utils.ts               # cn() etc.
  components/
    ui/                    # primitive shadcn-style components
    app/                   # sidebar, topbar
  proxy.ts                 # Next 16 proxy (replaces middleware.ts) — route guards
prisma/
  schema.prisma            # all data models
```

### Multi-tenant isolation

Every request flows through `withTenant()` which sets an AsyncLocalStorage context with `{userId, teamId, role}`. A Prisma client extension auto-injects `teamId` on every read/write to tenant-owned models (`Lead`, `Property`, `Document`, `Tag`, `AuditLog`, `Integration`, `Invite`). Code that legitimately needs to bypass scope (Auth.js adapter, invite lookup before acceptance) uses `prismaUnscoped`.

Activity, Task, Showing, LeadProperty, and LeadTag are scoped via their parent Lead/Property and validated at the service layer.

## Deploy

Target: Vercel. Set env vars in the Vercel dashboard. `DATABASE_URL` points to Neon (or similar). No config changes needed for Turbopack (default in Next 16).

## Roadmap

See `/Users/blessed/.claude/plans/fizzy-pondering-badger.md`. After phase 0 the order is: Leads CRM → Properties + RentCast → Showings + Calendar → Documents → AI assistant → Polish.
