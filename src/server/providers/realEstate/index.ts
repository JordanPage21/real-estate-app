// Factory for the active RealEstateDataProvider. The service layer calls
// `getRealEstateProvider()` — it never imports RentCastProvider directly — so
// we can swap implementations (or fall back to fixtures in dev/test) without
// touching callers.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { logger } from "@/lib/logger";
import { mapRentCastListing, RentCastProvider } from "./rentcast";
import type {
  ListingFilters,
  ProviderListing,
  RealEstateDataProvider,
} from "./types";

let cached: RealEstateDataProvider | null = null;

export function getRealEstateProvider(): RealEstateDataProvider {
  if (cached) return cached;
  const apiKey = process.env.RENTCAST_API_KEY;
  if (apiKey) {
    cached = new RentCastProvider(apiKey);
    return cached;
  }
  logger.warn(
    { provider: "rentcast" },
    "RENTCAST_API_KEY not set — using fixture-backed provider (dev/test mode)",
  );
  cached = new FixtureRealEstateProvider();
  return cached;
}

// Test hook — lets unit tests reset the cached singleton between cases.
export function _resetRealEstateProviderForTest(): void {
  cached = null;
}

const FIXTURES_DIR = path.join(process.cwd(), "src/server/providers/realEstate/__fixtures__");

async function loadFixture<T>(name: string): Promise<T> {
  const file = path.join(FIXTURES_DIR, name);
  const raw = await readFile(file, "utf8");
  return JSON.parse(raw) as T;
}

// Reads the recorded RentCast JSON payloads and runs them through the same
// mapper the live provider uses. Matches production shape exactly.
export class FixtureRealEstateProvider implements RealEstateDataProvider {
  async searchByAddress(q: string): Promise<ProviderListing[]> {
    const data = await loadFixture<unknown[]>("search-by-address.json");
    const query = q.trim().toLowerCase();
    const listings = data.map(mapRentCastListing);
    if (!query) return listings;
    // Loose contains-match so dev searches feel real without a backing index.
    return listings.filter((l) => l.address.toLowerCase().includes(query));
  }

  async getListing(externalId: string): Promise<ProviderListing | null> {
    const data = await loadFixture<unknown>("get-listing.json");
    if (!data || typeof data !== "object") return null;
    const listing = mapRentCastListing(data);
    // In fixture mode, the canonical listing always resolves regardless of id,
    // so dev flows (save, attach to lead, view detail) work end to end.
    return { ...listing, externalId: externalId.trim() || listing.externalId };
  }

  async searchListings(filters: ListingFilters): Promise<ProviderListing[]> {
    const data = await loadFixture<unknown[]>("search-listings.json");
    let listings = data.map(mapRentCastListing);
    if (filters.city) {
      const c = filters.city.toLowerCase();
      listings = listings.filter((l) => (l.city ?? "").toLowerCase() === c);
    }
    if (filters.state) {
      const s = filters.state.toLowerCase();
      listings = listings.filter((l) => (l.state ?? "").toLowerCase() === s);
    }
    if (filters.zip) {
      listings = listings.filter((l) => l.zip === filters.zip);
    }
    if (filters.priceMin !== undefined) {
      const min = filters.priceMin;
      listings = listings.filter((l) => l.price !== null && l.price >= min);
    }
    if (filters.priceMax !== undefined) {
      const max = filters.priceMax;
      listings = listings.filter((l) => l.price !== null && l.price <= max);
    }
    if (filters.bedsMin !== undefined) {
      const min = filters.bedsMin;
      listings = listings.filter((l) => l.beds !== null && l.beds >= min);
    }
    if (filters.bathsMin !== undefined) {
      const min = filters.bathsMin;
      listings = listings.filter((l) => l.baths !== null && l.baths >= min);
    }
    return listings;
  }
}
