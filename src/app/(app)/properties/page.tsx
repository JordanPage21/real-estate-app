import Link from "next/link";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { LibraryPropertyCard } from "@/components/properties/property-card";
import { listProperties, propertyListFiltersSchema } from "@/server/services/properties";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING", label: "Pending" },
  { value: "SOLD", label: "Sold" },
  { value: "OFF_MARKET", label: "Off market" },
] as const;

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;

  const filters = propertyListFiltersSchema.parse({
    q: firstParam(sp.q),
    status: firstParam(sp.status),
    city: firstParam(sp.city),
    priceMin: firstParam(sp.priceMin),
    priceMax: firstParam(sp.priceMax),
    bedsMin: firstParam(sp.bedsMin),
    page: firstParam(sp.page) ?? 1,
    pageSize: firstParam(sp.pageSize) ?? 50,
  });

  const { items, total } = await listProperties(filters);

  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));

  const buildPageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.status) params.set("status", filters.status);
    if (filters.city) params.set("city", filters.city);
    if (filters.priceMin !== undefined) params.set("priceMin", String(filters.priceMin));
    if (filters.priceMax !== undefined) params.set("priceMax", String(filters.priceMax));
    if (filters.bedsMin !== undefined) params.set("bedsMin", String(filters.bedsMin));
    if (filters.pageSize !== 50) params.set("pageSize", String(filters.pageSize));
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/properties?${qs}` : "/properties";
  };

  const inputClass =
    "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";
  const selectClass = inputClass;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Properties</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/properties/search"
            className="inline-flex h-9 items-center rounded-md border border-[var(--color-border)] px-3 text-sm font-medium hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-foreground)]"
          >
            Search external
          </Link>
          <Link
            href="/properties/new"
            className="inline-flex h-9 items-center rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
          >
            New property
          </Link>
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Search</span>
          <input
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Address, city, zip…"
            className={`${inputClass} w-64`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={selectClass}>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>City</span>
          <input
            type="text"
            name="city"
            defaultValue={filters.city ?? ""}
            className={`${inputClass} w-40`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Min price</span>
          <input
            type="number"
            min={0}
            name="priceMin"
            defaultValue={filters.priceMin ?? ""}
            className={`${inputClass} w-32`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Max price</span>
          <input
            type="number"
            min={0}
            name="priceMax"
            defaultValue={filters.priceMax ?? ""}
            className={`${inputClass} w-32`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
          <span>Min beds</span>
          <input
            type="number"
            min={0}
            name="bedsMin"
            defaultValue={filters.bedsMin ?? ""}
            className={`${inputClass} w-24`}
          />
        </label>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
        >
          Apply
        </button>
        <Link
          href="/properties"
          className="inline-flex h-10 items-center rounded-md px-3 text-sm font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)]"
        >
          Clear
        </Link>
      </form>

      {items.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <CardContent className="flex flex-col items-center gap-3 p-0">
            <CardTitle className="text-lg">No properties yet</CardTitle>
            <CardDescription>
              Add one manually or search by address.
            </CardDescription>
            <div className="mt-2 flex items-center gap-2">
              <Link
                href="/properties/new"
                className="inline-flex h-10 items-center rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
              >
                New property
              </Link>
              <Link
                href="/properties/search"
                className="inline-flex h-10 items-center rounded-md border border-[var(--color-border)] px-4 text-sm font-medium hover:bg-[var(--color-accent)]"
              >
                Search external
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <LibraryPropertyCard key={item.id} item={item} />
          ))}
        </div>
      )}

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
    </div>
  );
}
