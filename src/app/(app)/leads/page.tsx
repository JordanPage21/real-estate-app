import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmailInput, PhoneInput } from "@/components/leads/contact-inputs";
import { LeadsFilters } from "@/components/leads/leads-filters";
import { LeadsList } from "@/components/leads/leads-list";
import {
  leadListFiltersSchema,
  listLeads,
  listTeamMembers,
} from "@/server/services/leads";
import { listTags } from "@/server/services/tags";
import { createLeadAction } from "./actions";

const STATUS_OPTIONS = [
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "QUALIFIED", label: "Qualified" },
  { value: "SHOWING", label: "Showing" },
  { value: "OFFER", label: "Offer" },
  { value: "CLOSED_WON", label: "Closed won" },
  { value: "CLOSED_LOST", label: "Closed lost" },
] as const;

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;

  const filters = leadListFiltersSchema.parse({
    q: firstParam(sp.q),
    status: firstParam(sp.status),
    ownerId: firstParam(sp.ownerId),
    tagId: firstParam(sp.tagId),
    page: firstParam(sp.page) ?? 1,
    pageSize: firstParam(sp.pageSize) ?? 50,
  });

  const [{ items, total }, teamMembers, tags] = await Promise.all([
    listLeads(filters),
    listTeamMembers(),
    listTags(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));

  const buildPageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.status) params.set("status", filters.status);
    if (filters.ownerId) params.set("ownerId", filters.ownerId);
    if (filters.tagId) params.set("tagId", filters.tagId);
    if (filters.pageSize !== 50) params.set("pageSize", String(filters.pageSize));
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/leads?${qs}` : "/leads";
  };

  const selectClass =
    "h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Leads</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/leads/pipeline"
            className="inline-flex h-9 items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-foreground)]"
          >
            Pipeline
          </Link>
          <Link
            href="/leads/import"
            className="inline-flex h-9 items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-foreground)]"
          >
            Import CSV
          </Link>
          <a
            href="#new-lead"
            className="inline-flex h-9 items-center rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
          >
            New lead
          </a>
        </div>
      </div>

      <LeadsFilters
        teamMembers={teamMembers}
        tags={tags.map((t) => ({ id: t.id, name: t.name, color: t.color ?? null }))}
        current={{
          q: filters.q,
          status: filters.status,
          ownerId: filters.ownerId,
          tagId: filters.tagId,
        }}
      />

      <LeadsList items={items} />

      {total > filters.pageSize && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--color-muted-foreground)]">
            Page {filters.page} of {totalPages} · {total} total
          </span>
          <div className="flex items-center gap-2">
            {filters.page > 1 ? (
              <Link
                href={buildPageHref(filters.page - 1)}
                className="inline-flex h-9 items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium hover:bg-[var(--color-accent)]"
              >
                Previous
              </Link>
            ) : (
              <span className="inline-flex h-9 cursor-not-allowed items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium opacity-50">
                Previous
              </span>
            )}
            {filters.page < totalPages ? (
              <Link
                href={buildPageHref(filters.page + 1)}
                className="inline-flex h-9 items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium hover:bg-[var(--color-accent)]"
              >
                Next
              </Link>
            ) : (
              <span className="inline-flex h-9 cursor-not-allowed items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium opacity-50">
                Next
              </span>
            )}
          </div>
        </div>
      )}

      <Card id="new-lead">
        <CardHeader>
          <CardTitle>New lead</CardTitle>
          <CardDescription>Capture a lead. You'll be taken to the detail page to add more.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={createLeadAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">First name *</span>
              <Input name="firstName" required maxLength={80} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Last name</span>
              <Input name="lastName" maxLength={80} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Email</span>
              <EmailInput name="email" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Phone</span>
              <PhoneInput name="phone" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Source</span>
              <Input name="source" placeholder="Zillow, referral, etc." maxLength={80} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Owner</span>
              <select name="ownerId" className={selectClass} defaultValue="">
                <option value="">Unassigned</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name ?? m.email}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Status</span>
              <select name="status" className={selectClass} defaultValue="NEW">
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="md:col-span-2">
              <Button type="submit">Create lead</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
