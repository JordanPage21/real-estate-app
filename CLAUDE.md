@AGENTS.md

# Real-estate platform — agent handbook

This is a multi-tenant SaaS for real-estate agents: leads CRM, listings (via RentCast), showings + Google Calendar, documents (R2), and a Claude-powered assistant. Target scale ~20–100 users. The full strategic plan lives at `~/.claude/plans/fizzy-pondering-badger.md` — this file is the operational guide for agents working in this repo.

## Current state

**Phase 0 (foundation) and Phase 1 (Leads CRM) are COMPLETE and verified via `npm run build`.** (Phase 1 details + post-implementation developer notes in the Phase 1 section below.) What exists:

- Next.js 16 App Router + TypeScript, Tailwind 4, Prisma 6 + Postgres, Auth.js v5 (Google + Resend magic link).
- Prisma schema with all 14 models from the plan (`prisma/schema.prisma`).
- Tenant isolation: `src/server/db.ts` (Prisma extension) + `src/server/tenant-context.ts` (AsyncLocalStorage pinned to `globalThis`).
- ACL helpers: `src/lib/acl.ts` — `requireSession`, `requireRole`, `withTenant`.
- Auth: `src/server/auth.ts`, route handler at `src/app/api/auth/[...nextauth]/route.ts`, guard at `src/proxy.ts` (Next 16 name).
- UI primitives: `src/components/ui/{button,input,card}.tsx`, app chrome: `src/components/app/{sidebar,topbar}.tsx`, `(app)/layout.tsx`.
- Placeholder pages for every sidebar section: `/dashboard` has real counts, the rest are stubs labeled by phase.
- Login flow (`/login`), team creation (`/onboarding`), invite acceptance (`/accept-invite`).
- `.env.example` + README documenting setup.

**Phase 1 additions**: `/leads`, `/leads/[id]`, `/leads/pipeline`, `/leads/import` routes with full CRUD, drag-and-drop kanban (dnd-kit), tasks, activity timeline, CSV import. Services at `src/server/services/{leads,activities,tasks,tags,leads-import}.ts`. Pino logger at `src/lib/logger.ts`.

**What the codebase is NOT yet**: no property data / RentCast, no calendar / showings, no documents / R2, no AI assistant.

---

## Non-negotiable conventions

Every agent must follow these. Violations break tenant isolation or fail to compile on Next 16.

### Tenant isolation
- Tenant-owned DB access always goes through `withTenant(async (user) => { ... })` from `@/lib/acl`.
- Inside `withTenant`, use `prisma` (the extended client) from `@/server/db`. It auto-injects `teamId` on `Lead`, `Tag`, `Property`, `Document`, `AuditLog`, `Integration`, `Invite`.
- Models scoped *through a parent* (Activity, Task, Showing, LeadProperty, LeadTag) are NOT auto-filtered. Services must validate ownership via the parent (e.g. fetch Lead first, then its activities).
- `prismaUnscoped` from `@/server/db` is an escape hatch — only Auth.js adapter, invite lookup before acceptance, and team creation use it. Every new call site needs justification in a comment.
- Never instantiate a new `PrismaClient` or `AsyncLocalStorage`. Reuse the singletons.

### Next.js 16 specifics (read before writing framework code)
- `middleware.ts` is renamed to `proxy.ts`. Edge runtime is NOT supported in proxy — it runs on Node.
- `cookies()`, `headers()`, `params`, `searchParams` are all async. Always `await` them.
- Server actions are marked with `"use server"` directive (inside the function body for inline actions).
- Turbopack is the default. Do not pass `--turbopack`.
- When unsure about an API, consult `node_modules/next/dist/docs/01-app/` — the bundled docs are the source of truth.

### Auth + session
- Routes under `(app)/` are gated by `src/proxy.ts` AND should call `requireSession()` / `withTenant()` explicitly (defense in depth).
- Session shape: `{ user: { id, email, name, teamId, role } }`. Read via `await auth()` or `await requireSession()`.

### Validation + errors
- Every server action validates input with Zod. No exceptions.
- Throw descriptive errors. Server actions return normally or throw — don't swallow.
- Log via Pino (once added in phase 1); no `console.log` in server code beyond dev debugging.

### UI
- Use the existing `ui/` primitives (`Button`, `Input`, `Card`). Add new primitives in `src/components/ui/` following the same shadcn-style class-variance-authority pattern.
- Domain components go in `src/components/<domain>/` (e.g. `src/components/leads/`).
- Tailwind 4 with CSS variables in `globals.css`. Dark mode via `prefers-color-scheme`.

### What NOT to do
- Do not upgrade Prisma to 7 (requires driver adapters we don't need).
- Do not add server components that query `prisma` without `withTenant()` — you'll hit the tenant-context error.
- Do not rename `proxy.ts` back to `middleware.ts` — Next 16 will fail.
- Do not create new top-level directories in `src/` without a reason. The layout is `app/`, `server/`, `lib/`, `components/`.
- Do not commit `.env.local` (it's gitignored).

---

## Architecture map

```
src/
  app/                          # Next.js App Router
    (app)/                      # auth-gated routes (layout enforces session)
    api/                        # route handlers
      auth/[...nextauth]/       # Auth.js
      webhooks/                 # Twilio/Resend/DocuSign (phase 3/4)
      ai/chat/                  # streaming Claude endpoint (phase 5)
      cron/                     # Vercel Cron targets (phase 3)
    login/ onboarding/ accept-invite/  # public auth flows
  server/
    db.ts                       # prisma (extended) + prismaUnscoped
    tenant-context.ts           # AsyncLocalStorage singleton
    auth.ts                     # Auth.js config
    services/                   # domain logic (team.ts exists; add one per domain)
    providers/                  # external integrations (add in phase 2+)
    ai/                         # tools, prompts (phase 5)
  lib/
    acl.ts                      # requireSession, withTenant, requireRole
    crypto.ts                   # AES-GCM for integration secrets
    utils.ts                    # cn()
  components/
    ui/                         # primitives
    app/                        # sidebar, topbar
    <domain>/                   # leads, properties, showings, documents, assistant
  proxy.ts                      # Next 16 route guard
prisma/schema.prisma
```

### Layering rule

UI (server component or client component) → server action → service (`src/server/services/`) → provider (`src/server/providers/`) or `prisma`. Never call `prisma` directly from a component. Never call a provider from a UI component.

---

## Phase plan with parallel-agent tracks

Each phase lists **prerequisite work** (must be done sequentially first) and **parallel tracks** (agents that can run concurrently). Tracks own disjoint files. Where a track creates interfaces others depend on, that track's stubs must land in phase prerequisite — then the other tracks run against those types.

### How to spawn parallel tracks

Before fanning out, pick the phase and:
1. Land the phase prerequisite yourself (type signatures, schema changes, service stubs).
2. State the fan-out plan in one line: "Phase N — spawning K agents. A owns X, B owns Y, C owns Z. Verify with `npm run build && npm run typecheck`."
3. Spawn all agents in a single message (multiple Agent tool calls in one response).
4. When all report back, run `npm run build` + the phase's verification script yourself.

Each track below includes a **briefing** — copy-paste into the Agent `prompt` field when spawning.

---

### Phase 1 — Leads CRM

**Goal**: Real lead management — CRUD, pipeline kanban, detail timeline, tasks, CSV import.

**Prerequisite (sequential, do first)**:
- Install `@dnd-kit/core @dnd-kit/sortable` for the kanban.
- Create skeleton `src/server/services/leads.ts` with exported type signatures for all actions (so UI tracks can import types).
- Add Pino logger at `src/lib/logger.ts`.

**Parallel tracks** (5 agents):

| Track | Owns (creates unless noted) | Depends on |
|---|---|---|
| **A · Lead service + actions** | `src/server/services/leads.ts` (full impl), `src/server/services/activities.ts`, `src/server/services/tasks.ts`, `src/server/services/tags.ts` | prereq only |
| **B · List + filters page** | `src/app/(app)/leads/page.tsx` (replace stub), `src/components/leads/leads-list.tsx`, `src/components/leads/leads-filters.tsx` | Track A types |
| **C · Detail page + timeline** | `src/app/(app)/leads/[id]/page.tsx`, `src/components/leads/lead-detail.tsx`, `src/components/leads/lead-timeline.tsx`, `src/components/leads/task-list.tsx`, `src/components/leads/note-composer.tsx` | Track A types |
| **D · Pipeline kanban** | `src/app/(app)/leads/pipeline/page.tsx`, `src/components/leads/pipeline-board.tsx`, `src/components/leads/pipeline-card.tsx` | Track A types + dnd-kit |
| **E · CSV import** | `src/app/(app)/leads/import/page.tsx`, `src/server/services/leads-import.ts`, `src/components/leads/csv-preview.tsx` | Track A types |

**Briefing template** (for each track): "You're implementing Track <X> of Phase 1 (Leads CRM) in the real-estate-app repo. Read `CLAUDE.md` for conventions. You own these files: <list>. Do NOT modify files outside your list. Track A's service signatures are your contract — import from `@/server/services/leads`. Every server action uses `withTenant` from `@/lib/acl` and validates input with Zod. UI must use existing primitives from `@/components/ui`. Run `npm run build` before reporting done."

**Integration step** (after all tracks complete): Wire `/leads` routes into sidebar active state (already works via pathname match). Add any missing cross-component glue.

**Verification**:
- `npm run build` clean.
- E2E: create lead → move status in kanban → add task → add note → verify all show in timeline on detail page → CSV-import 5 rows → verify count matches.
- Cross-tenant test: sign in as user from team B, attempt `GET /leads/<team-A-lead-id>` → 404.

**Phase 1 developer notes** (written after implementation — read before starting Phase 2):

- **Pino logger lives at `@/lib/logger`** (`src/lib/logger.ts`). Import `logger` and emit structured objects: `logger.info({ leadId, teamId }, "lead created")`. Dev mode uses `pino-pretty`; prod mode emits JSON. No `console.log` in committed server code.
- **Tenant extension + Prisma types**: the extension in `src/server/db.ts` auto-injects `teamId` on writes at runtime, but **Prisma's generated types still require `teamId` in the create input**. Every `.create()` / `.createMany()` on a tenant-scoped model (`Lead`, `Tag`, `Property`, `Document`, `AuditLog`, `Integration`, `Invite`) must include `teamId: user.teamId` explicitly. The extension overrides it to the same value — there's no behavior difference, you just satisfy the type.
  ```ts
  await tx.auditLog.create({
    data: { teamId: user.teamId, userId: user.id, action: "x.y" },
  });
  ```
- **Parent-scoped models** (`Activity`, `Task`, `LeadProperty`, `LeadTag`, `Showing`) do NOT get `teamId` at all in their create input. Enforce tenant ownership by first loading the parent via the scoped client (`prisma.lead.findUnique({ where: { id } })`); a null return means either missing or cross-tenant — treat both as "Not found."
- **Zod v4 `z.record`** requires two args (keySchema, valueSchema). Use `z.record(z.string(), z.any())`, NOT `z.record(z.any())`.
- **Server action placement**: for mutations called from client components, put them in a route-local `actions.ts` file with `"use server"` at the top. Example: `src/app/(app)/leads/[id]/actions.ts`. Server components can alternatively define inline server actions and pass them to client components as props — both patterns are in use.
- **Skeleton/contract pattern for parallel tracks**: when Phase N's prereq lands a service skeleton for other tracks to import, stub each function as a real `async` function that `throw`s (NOT `declare function`). Real stubs let downstream tracks type-check and build while Track A is still working on the implementation; `declare function` would break the runtime module graph.
- **Framework gotchas**: `params` and `searchParams` are async in Next 16 — always `await params` inside `page.tsx`. `middleware.ts` is `proxy.ts`. Already documented above but easy to regress.
- **Existing Phase 1 services** (ready to import for Phase 2+):
  - `@/server/services/leads` — `listLeads`, `getLead`, `createLead`, `updateLead`, `deleteLead`, `changeLeadStatus`, `listPipeline`, `listTeamMembers`, plus Zod schemas and types (`LeadListItem`, `LeadWithRelations`, `PipelineLead`, `LeadCreateInput`, etc.).
  - `@/server/services/activities` — `createActivity`, `listLeadActivities`, `activityCreateSchema`. When Phase 2 wants to log "Saved property X to lead" as an activity, use `createActivity({ leadId, type: "SYSTEM", body: "..." })`.
  - `@/server/services/tasks` — `createTask`, `updateTask`, `toggleTask(id, done)`, `deleteTask(id)`, plus schemas. **Note**: `toggleTask` and `deleteTask` take positional args, not objects.
  - `@/server/services/tags` — `listTags`, `createTag`, `deleteTag`.
  - `@/server/services/leads-import` — CSV ingest; an in-house parser (no extra dep); 2000-row cap.
- **UI patterns used in Phase 1** (reusable for Phase 2 forms):
  - Status badges colored via a co-located `STATUS_STYLES` map in `leads-list.tsx`.
  - Inline edit forms use `<form action={serverAction}>` with `FormData`; server action parses with Zod then calls the service + `revalidatePath`.
  - Optimistic UI with rollback on error (see `pipeline-board.tsx`) is the reference pattern for drag-and-drop mutations.
- **Signature drift across parallel tracks is the #1 integration bug**. When briefing a track that CALLS a function another track is IMPLEMENTING, spell out the exact parameter shape (positional vs object arg) in the briefing. In Phase 1 the detail-page track drifted `toggleTask({ id, done })` vs the services track's `toggleTask(id, done)` — caught by `npm run typecheck` during director verification.

---

### Phase 2 — Properties + RentCast

**Goal**: Property library for each team, searchable via RentCast, saveable to leads.

**Prerequisite**:
- Add `RENTCAST_API_KEY` handling (env check).
- Land `src/server/providers/realEstate/types.ts` with the interface:
  ```ts
  interface RealEstateDataProvider {
    searchByAddress(q: string): Promise<ProviderListing[]>;
    getListing(externalId: string): Promise<ProviderListing | null>;
    searchListings(filters: ListingFilters): Promise<ProviderListing[]>;
  }
  ```
- Service stub `src/server/services/properties.ts` with exported type signatures.

**Parallel tracks** (4 agents):

| Track | Owns | Depends on |
|---|---|---|
| **A · RentCast adapter** | `src/server/providers/realEstate/rentcast.ts`, `src/server/providers/realEstate/index.ts` (factory), `src/server/providers/realEstate/__fixtures__/*.json` | types.ts (prereq) |
| **B · Property service** | `src/server/services/properties.ts` (full impl), server actions for search/save/manual-entry | types.ts, Track A (via DI) |
| **C · Property pages** | `src/app/(app)/properties/page.tsx`, `src/app/(app)/properties/[id]/page.tsx`, `src/app/(app)/properties/new/page.tsx`, `src/components/properties/search-form.tsx`, `src/components/properties/property-card.tsx`, `src/components/properties/property-detail.tsx` | Track B types |
| **D · Lead↔Property association** | Edits: `src/components/leads/lead-detail.tsx` (add "Saved properties" section), new: `src/components/properties/attach-to-lead-dialog.tsx` | Track B types + Phase 1 done |

**Briefing**: include "The `RealEstateDataProvider` interface in `src/server/providers/realEstate/types.ts` is the swap point — do not leak RentCast-specific types through the service boundary. Cache provider responses in `Property.rawJson` on save."

**Verification**:
- Unit test: contract test asserting `RentCastProvider` satisfies the interface (use fixtures).
- E2E: search "1600 Pennsylvania Ave" → save result → attach to a lead → visible on both lead detail and property detail.

**Phase 2 developer notes** (written after implementation — read before starting Phase 3):

- **Provider factory lives at `@/server/providers/realEstate`** (`index.ts`). `getRealEstateProvider()` is memoized; returns `RentCastProvider` when `RENTCAST_API_KEY` is set, otherwise a `FixtureRealEstateProvider` that reads `__fixtures__/*.json` (with a one-time `logger.warn`). Future providers add a concrete class + a branch in the factory; do NOT import `rentcast.ts` directly from services.
- **`ProviderListing.raw` maps to `Property.raw`** in the schema (NOT `rawJson` — the phase brief was slightly off). `saveProviderListing` persists `listing.raw` into `Property.raw` and `listing.photos` (string[]) into `Property.photos` (Json).
- **Property upsert uses the composite-unique key** `teamId_externalSource_externalId` (Prisma's default name for `@@unique([teamId, externalSource, externalId])`). Use `prisma.property.upsert({ where: { teamId_externalSource_externalId: { teamId: user.teamId, externalSource, externalId } }, ... })`.
- **`LeadProperty` is parent-scoped** (not in TENANT_MODELS). Always validate both parents (`lead` + `property`) exist in the tenant by loading each via the scoped client first. `attachPropertyToLead` is idempotent — existing pivot returns without a second activity/audit entry.
- **Activity logging pattern for cross-entity mutations**: `attachPropertyToLead` calls `createActivity({ leadId, type: "SYSTEM", body: "Saved property: <address>" })` *outside* the property/pivot transaction because `createActivity` opens its own `withTenant` scope. Strict atomicity for "pivot + activity" is sacrificed for scope isolation — follow the same pattern for future cross-entity mutations.
- **Existing Phase 2 services** (ready to import for Phase 3+):
  - `@/server/services/properties` — `listProperties`, `getProperty`, `createPropertyManual`, `updateProperty`, `deleteProperty`, `searchExternalListings`, `saveProviderListing`, `attachPropertyToLead`, `detachPropertyFromLead`, `listLeadProperties`, `listPropertyLeads` + all Zod schemas/types.
  - Phase 3 `Showing` creation will want to `attachPropertyToLead` implicitly when scheduling a showing for a lead×property pair that isn't saved yet — decide per UX.
- **UI patterns added in Phase 2**:
  - External search uses a dedicated `/properties/search?q=...` route (server component that calls `searchExternalListings`) rather than an inline client-fetched component. Matches the `/leads?q=...` searchParams pattern.
  - Modal dialog pattern (`attach-to-lead-dialog.tsx`): plain `<div role="dialog" aria-modal="true">` overlay, ESC + overlay-click + X to close, `router.refresh()` after the server action resolves. No new UI deps — reuse this for future modals before pulling in Radix/Headless UI.
  - `PropertyCard` exports two variants (`LibraryPropertyCard`, `SearchResultPropertyCard`) — the search-result variant renders its save button as a `<form action={saveProviderListingAction}>` with hidden inputs. Same pattern will work for Phase 4 document attach flows.
- **Action-file ownership convention**: when a single `actions.ts` serves multiple routes (as `src/app/(app)/properties/actions.ts` does for `/properties`, `/properties/[id]`, `/properties/new`, `/properties/search`, and cross-domain `attach-to-lead`), that's fine — prefer one top-level file per domain over sprinkling route-local action files when actions are mostly CRUD on the same resource.
- **Director reconcile from Phase 2**: Track C's `search/page.tsx` had an `implicitAny` on a `try { results = await ... }` pattern because the try-block branch assigned an array inside the catch, leaving the outer `let results;` untyped. Annotate with `let results: ProviderListing[] = []` and initialize at declaration to avoid this. Mention this explicitly in future Track C briefings.

---

### Phase 3 — Showings + Calendar

**Goal**: Scheduled showings with per-agent conflict detection, Google Calendar sync, reminders.

**Prerequisite**:
- Pick calendar lib (decision: **FullCalendar v6** — more polished). Install it.
- Land `src/server/services/showings.ts` signature.
- Land `src/server/providers/calendar.ts` interface (sync event + revoke event).

**Parallel tracks** (4 agents):

| Track | Owns | Depends on |
|---|---|---|
| **A · Showing service + conflict detection** | `src/server/services/showings.ts` (full impl incl. overlap SQL) | prereq types |
| **B · Google Calendar OAuth + sync** | `src/server/providers/calendar.ts`, `src/app/api/integrations/google/callback/route.ts`, `src/server/services/integrations.ts` (uses `crypto.ts` for token storage) | types, `lib/crypto.ts` (exists) |
| **C · Calendar UI** | `src/app/(app)/showings/page.tsx`, `src/app/(app)/showings/new/page.tsx`, `src/components/showings/calendar-view.tsx`, `src/components/showings/showing-form.tsx` | Track A types |
| **D · Reminders (cron + SMS/email)** | `src/app/api/cron/reminders/route.ts`, `src/server/providers/sms.ts` (Twilio), `src/server/providers/email.ts` (Resend), `vercel.json` (cron config) | Track A types |

**Briefing**: include "Conflict detection: SQL `tstzrange`-based check on `(agentId, startAt, endAt)`. Cron runs hourly; pick reminders where `now() BETWEEN startAt - T AND startAt - T + 1h` and `remindersSent` doesn't include `T`. Webhook signature verification required for any Twilio/Resend inbound — see `docs/data-security.md` bundled in Next."

**Verification**:
- E2E: schedule showing → Google Calendar event appears (test with personal account) → conflicting time rejected → SMS fires at T-1h (Twilio test creds).

---

### Phase 4 — Documents

**Goal**: Upload documents to R2, scope by team, attach to lead/property, DocuSign hand-off.

**Prerequisite**:
- R2 bucket provisioned; env vars filled.
- Land `src/server/services/documents.ts` signature.

**Parallel tracks** (2 agents):

| Track | Owns | Depends on |
|---|---|---|
| **A · Storage + API** | `src/server/providers/storage.ts` (R2/S3 client + presign), `src/app/api/documents/presign/route.ts`, `src/app/api/documents/[id]/download/route.ts`, `src/server/services/documents.ts` | prereq |
| **B · Document UI** | `src/app/(app)/documents/page.tsx`, `src/components/documents/upload-dropzone.tsx`, `src/components/documents/document-list.tsx`, edits to `src/components/leads/lead-detail.tsx` and `src/components/properties/property-detail.tsx` to add "Documents" sections | Track A presign API |

**Briefing**: include "Upload flow: client POSTs metadata to `/api/documents/presign` → receives presigned URL + doc id → uploads directly to R2 → client POSTs completion. Content-type whitelist: pdf/jpeg/png/docx/xlsx. Max 25 MB. Presigned GETs expire in 5 min."

**Verification**:
- Upload 10 MB PDF → download via link → expired URL returns 403. Filename XSS test (filename `<script>`).

---

### Phase 5 — AI assistant

**Goal**: In-app Claude assistant that can read/write the user's team data via tools, with prompt caching.

**Prerequisite**:
- Invoke the `claude-api` skill before starting — it has the latest Anthropic SDK patterns and prompt-caching guidance.
- Land tool schemas (Zod) at `src/server/ai/tools/schemas.ts`.
- Land `src/server/ai/types.ts` — `ToolContext = { user: SessionUser }` that all tools receive and use for tenant-safe calls.

**Parallel tracks** (4 agents — tools themselves parallelize further):

| Track | Owns | Depends on |
|---|---|---|
| **A · Claude tools** (split further: one agent per tool file) | `src/server/ai/tools/search-leads.ts`, `get-lead.ts`, `search-properties.ts`, `get-property.ts`, `schedule-showing.ts`, `create-task.ts`, `draft-email.ts`, `summarize-lead.ts`, `index.ts` | prereq schemas + services from phases 1–3 |
| **B · Streaming endpoint + system prompt** | `src/app/api/ai/chat/route.ts`, `src/server/ai/prompts/system.ts` (cached), `src/server/ai/runner.ts` (tool-use loop) | Track A index |
| **C · Chat UI** | `src/app/(app)/assistant/page.tsx`, `src/components/assistant/chat.tsx`, `src/components/assistant/message-list.tsx`, `src/components/assistant/tool-use-card.tsx` | Track B streaming contract |
| **D · Inline lead assistant** | `src/components/leads/assistant-panel.tsx`, edits to `src/components/leads/lead-detail.tsx` | Track B streaming contract |

**Sub-parallelism in Track A**: 8 tool files, one agent per file. All tools share:
- Import `ToolContext` from `@/server/ai/types`.
- Call services (`@/server/services/*`) which already enforce tenant scope via `withTenant`.
- Export `{ name, description, inputSchema, handler }`.

**Briefing (Track A tool, per file)**: "Implement the Claude tool at `src/server/ai/tools/<name>.ts`. Contract: export `{ name, description, inputSchema: ZodSchema, handler: (input, ctx: ToolContext) => Promise<string | object> }`. The `ctx.user` gives you the tenant — call the relevant service from `@/server/services/` which enforces tenant scope. Never call `prisma` directly. Description must be 1–2 sentences written for Claude to decide when to invoke. Return format: structured object or markdown string."

**Briefing (Track B)**: "Implement streaming chat endpoint using `@anthropic-ai/sdk`. Use the `claude-api` skill — it has current SDK patterns. Model: Claude Sonnet 4.6 (`claude-sonnet-4-6`). Use prompt caching on the system prompt and tool definitions. Tool-use loop with max 10 iterations. Wrap every tool call in `runWithTenant(tenantFromSession(user), ...)` so services see the tenant."

**Verification**:
- "Who are my hottest leads?" → invokes `search-leads` → returns results.
- Prompt-cache hit rate >80% after warmup (log from SDK response).
- Cross-tenant attempt (forge a tool-call input with another team's lead ID): service layer rejects via tenant middleware.

---

### Phase 6 — Polish

**Goal**: Production-grade UX + admin tools.

**Parallel tracks** (4 agents, fully independent):

| Track | Owns |
|---|---|
| **A · Dashboard metrics** | `src/app/(app)/dashboard/page.tsx` (replace stub with real pipeline $ value, 7d activity, upcoming showings, overdue tasks), `src/components/dashboard/*` |
| **B · Team + invite management** | `src/app/(app)/settings/members/page.tsx`, `src/app/(app)/settings/invites/page.tsx`, `src/server/services/invites.ts`, invite email template |
| **C · Integrations settings** | `src/app/(app)/settings/integrations/page.tsx`, connection UIs for Google/Twilio/Resend/RentCast/DocuSign |
| **D · Audit log viewer + onboarding checklist** | `src/app/(app)/settings/audit/page.tsx`, `src/components/dashboard/onboarding-checklist.tsx`, empty states, 404/500 pages, loading skeletons |

**Verification**: Lighthouse ≥ 90 on dashboard, leads, properties. axe-core clean on core flows.

---

## Verification playbook

Before marking any task complete:

1. `npm run build` — no TypeScript or compile errors.
2. `npm run typecheck` — passes.
3. For DB schema changes: `npm run db:migrate` and commit the generated migration.
4. If you touched auth or tenant middleware: cross-tenant integration test (query team-B resource while signed in as team-A user → expect 404 / forbidden).
5. If you touched a server action: throw-path test (invalid Zod input → no mutation).

## Getting help from the planning doc

The strategic plan (including tech-stack rationale, deploy plan, and security baseline) is at `~/.claude/plans/fizzy-pondering-badger.md`. Consult it when:
- Adding a new external integration not listed in phases above.
- Deploying or changing infra.
- Questioning a tech choice — the plan captures why.
