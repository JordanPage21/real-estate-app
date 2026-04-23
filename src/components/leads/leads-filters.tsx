"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "QUALIFIED", label: "Qualified" },
  { value: "SHOWING", label: "Showing" },
  { value: "OFFER", label: "Offer" },
  { value: "CLOSED_WON", label: "Closed won" },
  { value: "CLOSED_LOST", label: "Closed lost" },
] as const;

export interface LeadsFiltersProps {
  teamMembers: { id: string; name: string | null; email: string }[];
  tags: { id: string; name: string; color: string | null }[];
  current: {
    q?: string;
    status?: string;
    ownerId?: string;
    tagId?: string;
  };
}

export function LeadsFilters({ teamMembers, tags, current }: LeadsFiltersProps) {
  const router = useRouter();
  const [q, setQ] = useState(current.q ?? "");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirst = useRef(true);

  // Keep local state in sync when URL updates externally (e.g. Clear button).
  useEffect(() => {
    setQ(current.q ?? "");
  }, [current.q]);

  const pushWithParams = (next: Partial<LeadsFiltersProps["current"]>) => {
    const params = new URLSearchParams();
    const merged = { q, status: current.status, ownerId: current.ownerId, tagId: current.tagId, ...next };
    if (merged.q) params.set("q", merged.q);
    if (merged.status) params.set("status", merged.status);
    if (merged.ownerId) params.set("ownerId", merged.ownerId);
    if (merged.tagId) params.set("tagId", merged.tagId);
    const qs = params.toString();
    router.push(qs ? `/leads?${qs}` : "/leads");
  };

  // Debounce q → URL
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      pushWithParams({ q });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const selectClass =
    "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input
        type="search"
        placeholder="Search name, email, phone…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="max-w-xs"
      />
      <select
        className={selectClass}
        value={current.status ?? ""}
        onChange={(e) => pushWithParams({ status: e.target.value || undefined })}
        aria-label="Filter by status"
      >
        {STATUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={current.ownerId ?? ""}
        onChange={(e) => pushWithParams({ ownerId: e.target.value || undefined })}
        aria-label="Filter by owner"
      >
        <option value="">All owners</option>
        {teamMembers.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name ?? m.email}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={current.tagId ?? ""}
        onChange={(e) => pushWithParams({ tagId: e.target.value || undefined })}
        aria-label="Filter by tag"
      >
        <option value="">All tags</option>
        {tags.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setQ("");
          router.push("/leads");
        }}
      >
        Clear
      </Button>
    </div>
  );
}
