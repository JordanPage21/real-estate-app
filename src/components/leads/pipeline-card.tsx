"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Card } from "@/components/ui/card";
import type { PipelineLead } from "@/server/services/leads";

const currencyFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 0,
});

function formatBudget(min: number | null, max: number | null): string | null {
  if (min == null && max == null) return null;
  if (min != null && max != null) return `${currencyFmt.format(min)}-${currencyFmt.format(max)}`;
  if (min != null) return `${currencyFmt.format(min)}+`;
  return `up to ${currencyFmt.format(max as number)}`;
}

function displayName(lead: PipelineLead): string {
  const first = lead.firstName?.trim() ?? "";
  const last = lead.lastName?.trim() ?? "";
  const full = `${first} ${last}`.trim();
  return full || "Unnamed lead";
}

export function PipelineCard({ lead }: { lead: PipelineLead }) {
  const budget = formatBudget(lead.budgetMin, lead.budgetMax);
  const ownerLabel = lead.owner?.name?.trim() || lead.owner?.email || "Unassigned";
  const updated = formatDistanceToNow(new Date(lead.updatedAt), { addSuffix: true });

  return (
    <Card className="p-4 select-none">
      {/* Title is the only click-through — the rest of the card is the drag surface, */}
      {/* which avoids conflicts between drag gestures and link navigation. */}
      <Link
        href={`/leads/${lead.id}`}
        className="block text-sm font-medium leading-tight hover:underline"
        onPointerDown={(event) => event.stopPropagation()}
      >
        {displayName(lead)}
      </Link>

      <div className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {ownerLabel}
      </div>

      {budget && (
        <div className="mt-1 text-xs font-medium">{budget}</div>
      )}

      {lead.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {lead.tags.map(({ tag }) => (
            <span
              key={tag.id}
              className="rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: tag.color ? `${tag.color}22` : "var(--color-muted)",
                color: tag.color ?? "var(--color-foreground)",
                border: `1px solid ${tag.color ?? "var(--color-border)"}`,
              }}
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2 text-[10px] text-[var(--color-muted-foreground)]">
        Updated {updated}
      </div>
    </Card>
  );
}
