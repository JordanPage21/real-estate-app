"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PropertyListItem } from "@/server/services/properties";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { attachPropertyToLeadAction } from "@/app/(app)/properties/actions";

interface AttachToLeadDialogProps {
  leadId: string;
  properties: PropertyListItem[];
  alreadyAttachedIds: string[];
  open: boolean;
  onClose: () => void;
}

export function AttachToLeadDialog({
  leadId,
  properties,
  alreadyAttachedIds,
  open,
  onClose,
}: AttachToLeadDialogProps) {
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  // ESC-to-close
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Reset search on close
  useEffect(() => {
    if (!open) {
      setQuery("");
      setPendingId(null);
    }
  }, [open]);

  const attachedSet = useMemo(() => new Set(alreadyAttachedIds), [alreadyAttachedIds]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return properties;
    return properties.filter((p) => {
      const haystack = [p.address, p.city ?? "", p.state ?? "", p.zip ?? ""]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [properties, query]);

  if (!open) return null;

  function handleAttach(propertyId: string) {
    const fd = new FormData();
    fd.set("propertyId", propertyId);
    fd.set("leadId", leadId);
    setPendingId(propertyId);
    startTransition(async () => {
      await attachPropertyToLeadAction(fd);
      setPendingId(null);
      router.refresh();
      onClose();
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Attach property to lead"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Card className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold leading-none">
                Attach property to lead
              </h2>
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Pick a property from your team library.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-md p-1 text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-foreground)]"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className="mt-2">
            <Input
              type="search"
              placeholder="Search by address, city, state, or zip…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
        </CardHeader>

        <CardContent className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--color-muted-foreground)]">
              {properties.length === 0
                ? "No properties in your library yet."
                : "No properties match your search."}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {filtered.map((property) => {
                const already = attachedSet.has(property.id);
                const rowPending = pendingId === property.id && isPending;
                const locality = [property.city, property.state, property.zip]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <li
                    key={property.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{property.address}</p>
                      <div className="flex flex-wrap items-center gap-x-3 text-xs text-[var(--color-muted-foreground)]">
                        {locality && <span className="truncate">{locality}</span>}
                        {property.price != null && (
                          <span>${property.price.toLocaleString()}</span>
                        )}
                        <span>{formatBedsBaths(property)}</span>
                      </div>
                    </div>
                    {already ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled
                        className="text-[var(--color-muted-foreground)]"
                      >
                        Already saved
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => handleAttach(property.id)}
                      >
                        {rowPending ? "Attaching…" : "Attach"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] p-4">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}

function formatBedsBaths(p: PropertyListItem): string {
  const parts: string[] = [];
  if (p.beds != null) parts.push(`${p.beds} bd`);
  if (p.baths != null) parts.push(`${p.baths} ba`);
  if (p.sqft != null) parts.push(`${p.sqft.toLocaleString()} sqft`);
  return parts.join(" · ");
}
