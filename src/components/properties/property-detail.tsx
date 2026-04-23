"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { PropertyStatus } from "@prisma/client";
import type { PropertyWithRelations } from "@/server/services/properties";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deletePropertyAction,
  updatePropertyAction,
} from "@/app/(app)/properties/actions";

const STATUS_OPTIONS: PropertyStatus[] = ["ACTIVE", "PENDING", "SOLD", "OFF_MARKET"];

const STATUS_LABEL: Record<PropertyStatus, string> = {
  ACTIVE: "Active",
  PENDING: "Pending",
  SOLD: "Sold",
  OFF_MARKET: "Off market",
};

const STATUS_BADGE: Record<PropertyStatus, string> = {
  ACTIVE: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
  PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
  SOLD: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100",
  OFF_MARKET: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100",
};

function toStr(v: number | string | null | undefined): string {
  if (v === null || v === undefined) return "";
  return String(v);
}

function formatDate(d: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function leadName(lead: { firstName: string; lastName: string | null }): string {
  return [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim() || "(no name)";
}

export function PropertyDetail({ property }: { property: PropertyWithRelations }) {
  const [isPending, startTransition] = useTransition();
  const [deletePending, startDeleteTransition] = useTransition();

  const [address, setAddress] = useState(property.address);
  const [city, setCity] = useState(property.city ?? "");
  const [state, setState] = useState(property.state ?? "");
  const [zip, setZip] = useState(property.zip ?? "");
  const [price, setPrice] = useState(toStr(property.price));
  const [beds, setBeds] = useState(toStr(property.beds));
  const [baths, setBaths] = useState(toStr(property.baths));
  const [sqft, setSqft] = useState(toStr(property.sqft));
  const [lotSqft, setLotSqft] = useState(toStr(property.lotSqft));
  const [status, setStatus] = useState<PropertyStatus>(property.status);
  const [description, setDescription] = useState(property.description ?? "");

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await updatePropertyAction(formData);
    });
  }

  function handleDelete() {
    if (!confirm("Delete this property? This cannot be undone.")) return;
    const fd = new FormData();
    fd.set("id", property.id);
    startDeleteTransition(async () => {
      await deletePropertyAction(fd);
    });
  }

  const selectClass =
    "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-semibold leading-none">{property.address}</h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
                {[property.city, property.state].filter(Boolean).join(", ")}
                {property.zip ? ` ${property.zip}` : ""}
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[property.status]}`}
                >
                  {STATUS_LABEL[property.status]}
                </span>
                {property.externalSource && (
                  <span className="inline-flex items-center rounded-full border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-muted-foreground)]">
                    Source: {property.externalSource}
                  </span>
                )}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form action={handleSubmit} className="space-y-4">
            <input type="hidden" name="id" value={property.id} />

            <Field label="Address" required>
              <Input
                name="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="City">
                <Input name="city" value={city} onChange={(e) => setCity(e.target.value)} />
              </Field>
              <Field label="State">
                <Input
                  name="state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  maxLength={40}
                />
              </Field>
              <Field label="Zip">
                <Input
                  name="zip"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                  maxLength={16}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Price">
                <Input
                  name="price"
                  type="number"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </Field>
              <Field label="Status">
                <select
                  name="status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PropertyStatus)}
                  className={selectClass}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Field label="Beds">
                <Input
                  name="beds"
                  type="number"
                  min={0}
                  value={beds}
                  onChange={(e) => setBeds(e.target.value)}
                />
              </Field>
              <Field label="Baths">
                <Input
                  name="baths"
                  type="number"
                  min={0}
                  step="0.5"
                  value={baths}
                  onChange={(e) => setBaths(e.target.value)}
                />
              </Field>
              <Field label="Sqft">
                <Input
                  name="sqft"
                  type="number"
                  min={0}
                  value={sqft}
                  onChange={(e) => setSqft(e.target.value)}
                />
              </Field>
              <Field label="Lot sqft">
                <Input
                  name="lotSqft"
                  type="number"
                  min={0}
                  value={lotSqft}
                  onChange={(e) => setLotSqft(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Description">
              <textarea
                name="description"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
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
                {deletePending ? "Deleting…" : "Delete property"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Attached leads</CardTitle>
        </CardHeader>
        <CardContent>
          {property.leads.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              No leads have saved this property yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {property.leads.map((lp) => (
                <li
                  key={lp.lead.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-col">
                    <Link
                      href={`/leads/${lp.lead.id}`}
                      className="font-medium hover:underline"
                    >
                      {leadName(lp.lead)}
                    </Link>
                    {lp.lead.email && (
                      <span className="text-xs text-[var(--color-muted-foreground)]">
                        {lp.lead.email}
                      </span>
                    )}
                  </div>
                  <div className="text-right text-xs text-[var(--color-muted-foreground)]">
                    <div>
                      Saved by {lp.savedBy ? (lp.savedBy.name ?? lp.savedBy.email) : "—"}
                    </div>
                    <div>{formatDate(new Date(lp.savedAt))}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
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
