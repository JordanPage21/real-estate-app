"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { LeadWithRelations } from "@/server/services/leads";
import type {
  LeadPropertyWithProperty,
  PropertyListItem,
} from "@/server/services/properties";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmailInput, PhoneInput } from "@/components/leads/contact-inputs";
import { AttachToLeadDialog } from "@/components/properties/attach-to-lead-dialog";
import {
  updateLeadAction,
  changeLeadStatusAction,
  deleteLeadAction,
} from "@/app/(app)/leads/[id]/actions";
import { detachPropertyFromLeadAction } from "@/app/(app)/properties/actions";

type TeamMember = { id: string; name: string | null; email: string };

const STATUS_OPTIONS = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SHOWING",
  "OFFER",
  "CLOSED_WON",
  "CLOSED_LOST",
] as const;

const STATUS_COLORS: Record<string, string> = {
  NEW: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100",
  CONTACTED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-100",
  QUALIFIED: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-100",
  SHOWING: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
  OFFER: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-100",
  CLOSED_WON: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  CLOSED_LOST: "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-100",
};

const PROPERTY_STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
  SOLD: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
  OFF_MARKET: "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-100",
};

interface LeadDetailProps {
  lead: LeadWithRelations;
  teamMembers: TeamMember[];
  savedProperties: LeadPropertyWithProperty[];
  propertyLibrary: PropertyListItem[];
}

export function LeadDetail({
  lead,
  teamMembers,
  savedProperties,
  propertyLibrary,
}: LeadDetailProps) {
  const [isPending, startTransition] = useTransition();
  const [statusPending, startStatusTransition] = useTransition();
  const [deletePending, startDeleteTransition] = useTransition();
  const [attachOpen, setAttachOpen] = useState(false);

  const [firstName, setFirstName] = useState(lead.firstName);
  const [lastName, setLastName] = useState(lead.lastName ?? "");
  const [email, setEmail] = useState(lead.email ?? "");
  const [phone, setPhone] = useState(lead.phone ?? "");
  const [source, setSource] = useState(lead.source ?? "");
  const [ownerId, setOwnerId] = useState(lead.ownerId ?? "");
  const [budgetMin, setBudgetMin] = useState(
    lead.budgetMin !== null && lead.budgetMin !== undefined ? String(lead.budgetMin) : "",
  );
  const [budgetMax, setBudgetMax] = useState(
    lead.budgetMax !== null && lead.budgetMax !== undefined ? String(lead.budgetMax) : "",
  );
  const [notes, setNotes] = useState(lead.notes ?? "");

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await updateLeadAction(formData);
    });
  }

  function handleStatusChange(status: string) {
    const fd = new FormData();
    fd.set("id", lead.id);
    fd.set("status", status);
    startStatusTransition(async () => {
      await changeLeadStatusAction(fd);
    });
  }

  function handleDelete() {
    if (!confirm("Delete this lead? This cannot be undone.")) return;
    const fd = new FormData();
    fd.set("id", lead.id);
    startDeleteTransition(async () => {
      await deleteLeadAction(fd);
    });
  }

  const displayName =
    [lead.firstName, lead.lastName].filter(Boolean).join(" ") || "(unnamed lead)";

  const attachedIds = savedProperties.map((lp) => lp.propertyId);

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-semibold leading-none">{displayName}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    STATUS_COLORS[lead.status] ?? ""
                  }`}
                >
                  {lead.status.replace("_", " ")}
                </span>
                {lead.tags.map(({ tag }) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: tag.color ?? "var(--color-muted)",
                      color: tag.color ? "#fff" : "var(--color-muted-foreground)",
                    }}
                  >
                    {tag.name}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm text-[var(--color-muted-foreground)]">Status</label>
              <select
                className="h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm"
                defaultValue={lead.status}
                disabled={statusPending}
                onChange={(e) => handleStatusChange(e.target.value)}
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form action={handleSubmit} className="space-y-4">
            <input type="hidden" name="id" value={lead.id} />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="First name" required>
                <Input
                  name="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </Field>
              <Field label="Last name">
                <Input
                  name="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </Field>
              <Field label="Email">
                <EmailInput
                  name="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Field label="Phone">
                <PhoneInput
                  name="phone"
                  value={phone}
                  onChange={(next) => setPhone(next)}
                />
              </Field>
              <Field label="Source">
                <Input
                  name="source"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </Field>
              <Field label="Owner">
                <select
                  name="ownerId"
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">Unassigned</option>
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name ?? m.email}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Budget min">
                <Input
                  name="budgetMin"
                  type="number"
                  min={0}
                  value={budgetMin}
                  onChange={(e) => setBudgetMin(e.target.value)}
                />
              </Field>
              <Field label="Budget max">
                <Input
                  name="budgetMax"
                  type="number"
                  min={0}
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Notes">
              <textarea
                name="notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="flex w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
              />
            </Field>

            <div className="flex items-center justify-between">
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving…" : "Save changes"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={handleDelete}
                disabled={deletePending}
                className="text-[var(--color-destructive)] hover:bg-[var(--color-destructive)]/10 hover:text-[var(--color-destructive)]"
              >
                {deletePending ? "Deleting…" : "Delete lead"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <SavedPropertiesCard
        leadId={lead.id}
        savedProperties={savedProperties}
        onAttachClick={() => setAttachOpen(true)}
      />

      <AttachToLeadDialog
        leadId={lead.id}
        properties={propertyLibrary}
        alreadyAttachedIds={attachedIds}
        open={attachOpen}
        onClose={() => setAttachOpen(false)}
      />
    </>
  );
}

function SavedPropertiesCard({
  leadId,
  savedProperties,
  onAttachClick,
}: {
  leadId: string;
  savedProperties: LeadPropertyWithProperty[];
  onAttachClick: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle>
            Saved properties{" "}
            <span className="text-sm font-normal text-[var(--color-muted-foreground)]">
              ({savedProperties.length})
            </span>
          </CardTitle>
          {savedProperties.length > 0 && (
            <Button type="button" size="sm" variant="outline" onClick={onAttachClick}>
              Attach property
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {savedProperties.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-[var(--color-muted-foreground)]">
              No saved properties yet.
            </p>
            <Button type="button" size="sm" variant="outline" onClick={onAttachClick}>
              Attach property
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {savedProperties.map((lp) => (
              <SavedPropertyRow key={lp.propertyId} leadProperty={lp} leadId={leadId} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SavedPropertyRow({
  leadProperty,
  leadId,
}: {
  leadProperty: LeadPropertyWithProperty;
  leadId: string;
}) {
  const [detachPending, startDetach] = useTransition();
  const { property } = leadProperty;

  const locality = [property.city, property.state, property.zip]
    .filter(Boolean)
    .join(", ");

  const bedsBaths: string[] = [];
  if (property.beds != null) bedsBaths.push(`${property.beds} bd`);
  if (property.baths != null) bedsBaths.push(`${property.baths} ba`);
  if (property.sqft != null) bedsBaths.push(`${property.sqft.toLocaleString()} sqft`);

  function handleDetach() {
    const fd = new FormData();
    fd.set("propertyId", property.id);
    fd.set("leadId", leadId);
    startDetach(async () => {
      await detachPropertyFromLeadAction(fd);
    });
  }

  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/properties/${property.id}`}
            className="truncate text-sm font-medium text-[var(--color-primary)] hover:underline"
          >
            {property.address}
          </Link>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              PROPERTY_STATUS_COLORS[property.status] ?? ""
            }`}
          >
            {property.status.replace("_", " ")}
          </span>
        </div>
        {locality && (
          <p className="truncate text-xs text-[var(--color-muted-foreground)]">
            {locality}
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-[var(--color-muted-foreground)]">
          {property.price != null && (
            <span className="font-medium text-[var(--color-card-foreground)]">
              ${property.price.toLocaleString()}
            </span>
          )}
          {bedsBaths.length > 0 && <span>{bedsBaths.join(" · ")}</span>}
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={handleDetach}
        disabled={detachPending}
        className="shrink-0 text-[var(--color-destructive)] hover:bg-[var(--color-destructive)]/10 hover:text-[var(--color-destructive)]"
      >
        {detachPending ? "Detaching…" : "Detach"}
      </Button>
    </li>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">
        {label}
        {required && <span className="text-[var(--color-destructive)]"> *</span>}
      </span>
      {children}
    </label>
  );
}
