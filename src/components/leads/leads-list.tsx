import Link from "next/link";
import type { LeadStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import type { LeadListItem } from "@/server/services/leads";
import { deleteLeadAction } from "@/app/(app)/leads/actions";

const STATUS_STYLES: Record<LeadStatus, { bg: string; label: string }> = {
  NEW: { bg: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100", label: "New" },
  CONTACTED: {
    bg: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100",
    label: "Contacted",
  },
  QUALIFIED: {
    bg: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-100",
    label: "Qualified",
  },
  SHOWING: {
    bg: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-100",
    label: "Showing",
  },
  OFFER: {
    bg: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
    label: "Offer",
  },
  CLOSED_WON: {
    bg: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
    label: "Closed won",
  },
  CLOSED_LOST: {
    bg: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100",
    label: "Closed lost",
  },
};

function StatusBadge({ status }: { status: LeadStatus }) {
  const { bg, label } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${bg}`}
    >
      {label}
    </span>
  );
}

function formatDate(d: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function fullName(item: LeadListItem) {
  return [item.firstName, item.lastName].filter(Boolean).join(" ").trim() || "(no name)";
}

export function LeadsList({ items }: { items: LeadListItem[] }) {
  if (items.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center p-12 text-center">
        <CardContent className="flex flex-col items-center gap-3 p-0">
          <CardTitle className="text-lg">No leads yet</CardTitle>
          <CardDescription>
            Capture your first lead to start tracking activity and showings.
          </CardDescription>
          <Link
            href="#new-lead"
            className="mt-2 inline-flex h-10 items-center justify-center rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
          >
            New lead
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
      <table className="w-full text-sm">
        <thead className="bg-[var(--color-muted)] text-left text-xs uppercase text-[var(--color-muted-foreground)]">
          <tr>
            <th className="px-4 py-3 font-medium">Name</th>
            <th className="px-4 py-3 font-medium">Contact</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Owner</th>
            <th className="px-4 py-3 font-medium">Tags</th>
            <th className="px-4 py-3 font-medium">Activity</th>
            <th className="px-4 py-3 font-medium">Updated</th>
            <th className="px-4 py-3 font-medium" />
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">
          {items.map((item) => (
            <tr key={item.id} className="hover:bg-[var(--color-muted)]/40">
              <td className="px-4 py-3 font-medium">
                <Link
                  href={`/leads/${item.id}`}
                  className="hover:underline"
                >
                  {fullName(item)}
                </Link>
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                <div className="flex flex-col">
                  {item.email && <span>{item.email}</span>}
                  {item.phone && <span>{item.phone}</span>}
                  {!item.email && !item.phone && <span>—</span>}
                </div>
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={item.status} />
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                {item.owner ? item.owner.name ?? item.owner.email : "—"}
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                {item.tags.length > 0
                  ? item.tags.map((t) => t.tag.name).join(", ")
                  : "—"}
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                {item._count.activities}
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                {formatDate(item.updatedAt)}
              </td>
              <td className="px-4 py-3 text-right">
                <form action={deleteLeadAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <Button
                    variant="ghost"
                    size="sm"
                    type="submit"
                    className="text-[var(--color-destructive)]"
                  >
                    Delete
                  </Button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
