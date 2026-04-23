import Link from "next/link";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { CalendarView } from "@/components/showings/calendar-view";
import {
  listShowings,
  listCalendarRange,
  showingListFiltersSchema,
  type ShowingListItem,
  type ShowingStatus,
} from "@/server/services/showings";
import { listTeamMembers } from "@/server/services/leads";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELED", label: "Canceled" },
] as const;

const STATUS_STYLES: Record<ShowingStatus, string> = {
  SCHEDULED:
    "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]",
  CONFIRMED: "bg-emerald-600 text-white",
  COMPLETED:
    "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
  CANCELED:
    "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)]",
};

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

function endOfMonthPlus(d: Date, monthsAhead: number): Date {
  // Last millisecond of (current month + monthsAhead).
  return new Date(d.getFullYear(), d.getMonth() + monthsAhead + 1, 1, 0, 0, 0, 0);
}

function toDateInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function leadName(lead: ShowingListItem["lead"]): string {
  const name = [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim();
  return name || "Lead";
}

function agentName(agent: ShowingListItem["agent"]): string {
  return agent.name ?? agent.email;
}

export default async function ShowingsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;

  const now = new Date();
  const defaultFrom = startOfMonth(now);
  const defaultTo = endOfMonthPlus(now, 2);

  const fromRaw = firstParam(sp.from);
  const toRaw = firstParam(sp.to);
  const agentRaw = firstParam(sp.agentId);
  const statusRaw = firstParam(sp.status);

  const filters = showingListFiltersSchema.parse({
    agentId: agentRaw || undefined,
    status: statusRaw || undefined,
    from: fromRaw || defaultFrom,
    to: toRaw || defaultTo,
  });

  const [events, { items }, members] = await Promise.all([
    listCalendarRange({
      agentId: filters.agentId,
      start: filters.from!,
      end: filters.to!,
    }),
    listShowings(filters),
    listTeamMembers(),
  ]);

  const inputClass =
    "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";
  const selectClass = inputClass;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Showings</h1>
        <Link
          href="/showings/new"
          className="inline-flex h-9 items-center rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
        >
          New showing
        </Link>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Agent</span>
          <select
            name="agentId"
            defaultValue={filters.agentId ?? ""}
            className={selectClass}
          >
            <option value="">All agents</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name ?? member.email}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Status</span>
          <select
            name="status"
            defaultValue={filters.status ?? ""}
            className={selectClass}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>From</span>
          <input
            type="date"
            name="from"
            defaultValue={toDateInputValue(filters.from ?? defaultFrom)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>To</span>
          <input
            type="date"
            name="to"
            defaultValue={toDateInputValue(filters.to ?? defaultTo)}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
        >
          Apply
        </button>
        <Link
          href="/showings"
          className="inline-flex h-10 items-center rounded-md px-3 text-sm font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)]"
        >
          Clear
        </Link>
      </form>

      <CalendarView events={events} />

      {items.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <CardContent className="flex flex-col items-center gap-3 p-0">
            <CardTitle className="text-lg">No showings in range</CardTitle>
            <CardDescription>
              Schedule a showing to see it here and on the calendar.
            </CardDescription>
            <div className="mt-2">
              <Link
                href="/showings/new"
                className="inline-flex h-10 items-center rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
              >
                New showing
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
          <table className="w-full border-collapse text-sm">
            <thead className="text-left text-xs text-[var(--color-muted-foreground)]">
              <tr>
                <th className="px-3 py-2 font-medium">Date/time</th>
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">Lead</th>
                <th className="px-3 py-2 font-medium">Property</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {items.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--color-muted)]">
                  <td className="px-3 py-2">
                    <Link
                      href={`/showings/${s.id}`}
                      className="font-medium hover:underline"
                    >
                      {s.startAt.toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{agentName(s.agent)}</td>
                  <td className="px-3 py-2">{leadName(s.lead)}</td>
                  <td className="px-3 py-2">{s.property.address}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[s.status]}`}
                    >
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
