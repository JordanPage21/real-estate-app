// Contract for real-estate data providers. The service layer is written against
// this interface so we can swap RentCast for another provider without touching
// UI or domain logic. Concrete providers live alongside this file (e.g. rentcast.ts).

export type ProviderListingStatus = "ACTIVE" | "PENDING" | "SOLD" | "OFF_MARKET";

export type ProviderListing = {
  externalId: string;
  externalSource: string;
  address: string;
  city: string | null;
  state: string | null;
  zip: string | null;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  lotSqft: number | null;
  status: ProviderListingStatus;
  description: string | null;
  photos: string[];
  // Original, unmodified response from the provider. Persisted to `Property.raw`
  // on save so we can re-render later without an extra API call.
  raw: unknown;
};

export type ListingFilters = {
  city?: string;
  state?: string;
  zip?: string;
  priceMin?: number;
  priceMax?: number;
  bedsMin?: number;
  bathsMin?: number;
};

export interface RealEstateDataProvider {
  searchByAddress(q: string): Promise<ProviderListing[]>;
  getListing(externalId: string): Promise<ProviderListing | null>;
  searchListings(filters: ListingFilters): Promise<ProviderListing[]>;
}

// Source identifier written to `Property.externalSource`. New providers add a
// constant here and implement the interface above.
export const PROVIDER_RENTCAST = "rentcast" as const;
export type ProviderSource = typeof PROVIDER_RENTCAST;
