import Link from "next/link";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { SearchResultPropertyCard } from "@/components/properties/property-card";
import { SearchForm } from "@/components/properties/search-form";
import {
  providerSearchSchema,
  searchExternalListings,
  type ProviderListing,
} from "@/server/services/properties";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function PropertySearchPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const rawQ = firstParam(sp.q)?.trim();

  // When q is empty, show the form alone.
  if (!rawQ) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <Header />
        <Card>
          <CardContent className="flex flex-col gap-4 p-6">
            <div>
              <h2 className="text-lg font-semibold">Search external listings</h2>
              <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                Search by address to find listings via our real-estate data provider.
                Save results to your team library to attach them to leads.
              </p>
            </div>
            <SearchForm />
          </CardContent>
        </Card>
      </div>
    );
  }

  // Validate the query via the service's schema.
  const parsed = providerSearchSchema.safeParse({ query: rawQ });
  if (!parsed.success) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <Header />
        <SearchForm initialQuery={rawQ} />
        <Card>
          <CardContent className="p-6 text-sm text-[var(--color-destructive)]">
            {parsed.error.issues[0]?.message ?? "Invalid search query."}
          </CardContent>
        </Card>
      </div>
    );
  }

  let results: ProviderListing[] = [];
  let errorMessage: string | null = null;
  try {
    results = await searchExternalListings({ query: parsed.data.query });
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "Search failed.";
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Header />
      <SearchForm initialQuery={parsed.data.query} />

      {errorMessage ? (
        <Card>
          <CardContent className="p-6 text-sm text-[var(--color-destructive)]">
            {errorMessage}
          </CardContent>
        </Card>
      ) : results.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <CardContent className="flex flex-col items-center gap-3 p-0">
            <CardTitle className="text-lg">No results</CardTitle>
            <CardDescription>
              No listings matched &ldquo;{parsed.data.query}&rdquo;. Try another address.
            </CardDescription>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((listing) => (
            <SearchResultPropertyCard
              key={`${listing.externalSource}:${listing.externalId}`}
              listing={listing}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Header() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <Link
          href="/properties"
          className="text-sm text-[var(--color-muted-foreground)] hover:underline"
        >
          ← Back to properties
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">Search external listings</h1>
      </div>
    </div>
  );
}
