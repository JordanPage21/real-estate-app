import Link from "next/link";
import type { PropertyStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { saveProviderListingAction } from "@/app/(app)/properties/actions";
import type { PropertyListItem, ProviderListing } from "@/server/services/properties";

const STATUS_STYLES: Record<PropertyStatus, { bg: string; label: string }> = {
  ACTIVE: {
    bg: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
    label: "Active",
  },
  PENDING: {
    bg: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
    label: "Pending",
  },
  SOLD: {
    bg: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100",
    label: "Sold",
  },
  OFF_MARKET: {
    bg: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100",
    label: "Off market",
  },
};

function StatusBadge({ status }: { status: PropertyStatus }) {
  const { bg, label } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${bg}`}
    >
      {label}
    </span>
  );
}

function formatPrice(price: number | null | undefined) {
  if (price === null || price === undefined) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(price);
}

function formatInt(n: number | null | undefined) {
  if (n === null || n === undefined) return null;
  return new Intl.NumberFormat("en-US").format(n);
}

function formatSpecs(opts: {
  beds: number | null | undefined;
  baths: number | null | undefined;
  sqft: number | null | undefined;
}): string | null {
  const parts: string[] = [];
  if (opts.beds !== null && opts.beds !== undefined) parts.push(`${opts.beds} bd`);
  if (opts.baths !== null && opts.baths !== undefined) parts.push(`${opts.baths} ba`);
  if (opts.sqft !== null && opts.sqft !== undefined) {
    parts.push(`${formatInt(opts.sqft)} sqft`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function locationLine(p: {
  city: string | null;
  state: string | null;
  zip: string | null;
}): string | null {
  const cityState = [p.city, p.state].filter(Boolean).join(", ");
  const line = [cityState, p.zip].filter(Boolean).join(" ");
  return line.length > 0 ? line : null;
}

function CardBody(props: {
  address: string;
  location: string | null;
  price: string | null;
  specs: string | null;
  status: PropertyStatus;
}) {
  return (
    <CardContent className="flex flex-col gap-2 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="font-semibold leading-tight">{props.address}</div>
        <StatusBadge status={props.status} />
      </div>
      {props.location && (
        <div className="text-sm text-[var(--color-muted-foreground)]">{props.location}</div>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {props.price && <div className="text-lg font-semibold">{props.price}</div>}
        {props.specs && (
          <div className="text-sm text-[var(--color-muted-foreground)]">{props.specs}</div>
        )}
      </div>
    </CardContent>
  );
}

/**
 * Library card — wraps in <Link> to detail page.
 */
export function LibraryPropertyCard({ item }: { item: PropertyListItem }) {
  const location = locationLine(item);
  const price = formatPrice(item.price);
  const specs = formatSpecs({ beds: item.beds, baths: item.baths, sqft: item.sqft });

  return (
    <Link
      href={`/properties/${item.id}`}
      className="block transition-colors hover:border-[var(--color-primary)]"
    >
      <Card className="h-full hover:border-[var(--color-primary)]">
        <CardBody
          address={item.address}
          location={location}
          price={price}
          specs={specs}
          status={item.status}
        />
        {item._count.leads > 0 && (
          <div className="border-t border-[var(--color-border)] px-5 py-2 text-xs text-[var(--color-muted-foreground)]">
            Saved to {item._count.leads} {item._count.leads === 1 ? "lead" : "leads"}
          </div>
        )}
      </Card>
    </Link>
  );
}

/**
 * Search-result card — renders a "Save to library" form.
 */
export function SearchResultPropertyCard({ listing }: { listing: ProviderListing }) {
  const location = locationLine(listing);
  const price = formatPrice(listing.price);
  const specs = formatSpecs({
    beds: listing.beds,
    baths: listing.baths,
    sqft: listing.sqft,
  });

  return (
    <Card className="flex h-full flex-col">
      <CardBody
        address={listing.address}
        location={location}
        price={price}
        specs={specs}
        status={listing.status}
      />
      <div className="mt-auto border-t border-[var(--color-border)] p-4">
        <form action={saveProviderListingAction}>
          <input type="hidden" name="externalId" value={listing.externalId} />
          <input type="hidden" name="externalSource" value={listing.externalSource} />
          <Button type="submit" size="sm" className="w-full">
            Save to library
          </Button>
        </form>
      </div>
    </Card>
  );
}
