"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createShowingAction,
  updateShowingAction,
} from "@/app/(app)/showings/actions";
import type { ShowingWithRelations } from "@/server/services/showings";

type LeadOption = { id: string; firstName: string; lastName?: string | null };
type PropertyOption = { id: string; address: string; city?: string | null };
type MemberOption = { id: string; name?: string | null; email: string };

const STATUS_OPTIONS = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELED", label: "Canceled" },
] as const;

const inputClass =
  "h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

// Format a Date as a YYYY-MM-DDTHH:mm string suitable for <input type="datetime-local">.
// Uses local components so the value shown matches the local time the user scheduled.
function toDatetimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function leadLabel(lead: LeadOption): string {
  const name = [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim();
  return name || lead.id;
}

function propertyLabel(p: PropertyOption): string {
  return p.city ? `${p.address} (${p.city})` : p.address;
}

function memberLabel(m: MemberOption): string {
  return m.name ? `${m.name} (${m.email})` : m.email;
}

export function ShowingForm({
  mode,
  leads,
  properties,
  members,
  initial,
  errorMessage,
}: {
  mode: "create" | "edit";
  leads: LeadOption[];
  properties: PropertyOption[];
  members: MemberOption[];
  initial?: ShowingWithRelations;
  errorMessage?: string | null;
}) {
  const [force, setForce] = useState<boolean>(false);

  const initialStart = initial ? toDatetimeLocal(new Date(initial.startAt)) : "";
  const initialEnd = initial ? toDatetimeLocal(new Date(initial.endAt)) : "";

  const action = mode === "create" ? createShowingAction : updateShowingAction;

  return (
    <form action={action} className="space-y-4">
      {mode === "edit" && initial ? (
        <input type="hidden" name="id" value={initial.id} />
      ) : null}

      {errorMessage ? (
        <div className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 p-3 text-sm text-[var(--color-destructive)]">
          {errorMessage}
        </div>
      ) : null}

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Lead <span className="text-[var(--color-destructive)]">*</span>
        </span>
        <select
          name="leadId"
          required
          defaultValue={initial?.leadId ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select a lead…
          </option>
          {leads.map((lead) => (
            <option key={lead.id} value={lead.id}>
              {leadLabel(lead)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Property <span className="text-[var(--color-destructive)]">*</span>
        </span>
        <select
          name="propertyId"
          required
          defaultValue={initial?.propertyId ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select a property…
          </option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {propertyLabel(property)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Agent <span className="text-[var(--color-destructive)]">*</span>
        </span>
        <select
          name="agentId"
          required
          defaultValue={initial?.agentId ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select an agent…
          </option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {memberLabel(member)}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Start <span className="text-[var(--color-destructive)]">*</span>
          </span>
          <Input
            type="datetime-local"
            name="startAt"
            required
            defaultValue={initialStart}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            End <span className="text-[var(--color-destructive)]">*</span>
          </span>
          <Input
            type="datetime-local"
            name="endAt"
            required
            defaultValue={initialEnd}
          />
        </label>
      </div>

      {mode === "edit" ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Status</span>
          <select
            name="status"
            defaultValue={initial?.status ?? "SCHEDULED"}
            className={inputClass}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Notes</span>
        <textarea
          name="notes"
          rows={4}
          defaultValue={initial?.notes ?? ""}
          className="flex w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="force"
          value="1"
          checked={force}
          onChange={(e) => setForce(e.target.checked)}
        />
        <span>Override conflict warning</span>
      </label>

      <div className="flex items-center gap-3">
        <Button type="submit">
          {mode === "create" ? "Schedule showing" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

export default ShowingForm;
