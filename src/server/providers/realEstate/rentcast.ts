// RentCast concrete implementation of RealEstateDataProvider.
// Swap point: nothing RentCast-specific should leak past this module.
import { logger } from "@/lib/logger";
import {
  PROVIDER_RENTCAST,
  type ListingFilters,
  type ProviderListing,
  type ProviderListingStatus,
  type RealEstateDataProvider,
} from "./types";

const RENTCAST_BASE_URL = "https://api.rentcast.io/v1";

// RentCast's public status strings → our canonical enum values. Anything we
// haven't seen maps to ACTIVE so the UI never shows an empty status chip.
const STATUS_MAP: Record<string, ProviderListingStatus> = {
  active: "ACTIVE",
  "for sale": "ACTIVE",
  "for rent": "ACTIVE",
  listed: "ACTIVE",
  pending: "PENDING",
  "under contract": "PENDING",
  "in escrow": "PENDING",
  sold: "SOLD",
  closed: "SOLD",
  "off market": "OFF_MARKET",
  inactive: "OFF_MARKET",
  withdrawn: "OFF_MARKET",
  cancelled: "OFF_MARKET",
  expired: "OFF_MARKET",
};

function mapStatus(raw: unknown): ProviderListingStatus {
  if (typeof raw !== "string") return "ACTIVE";
  return STATUS_MAP[raw.trim().toLowerCase()] ?? "ACTIVE";
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toStringOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function normalizePhotos(raw: Record<string, unknown>): string[] {
  const photos = raw["photos"];
  if (Array.isArray(photos)) {
    return photos
      .map((p) => {
        if (typeof p === "string") return p;
        if (p && typeof p === "object") {
          const url = (p as Record<string, unknown>)["url"];
          if (typeof url === "string") return url;
        }
        return null;
      })
      .filter((s): s is string => typeof s === "string" && s.length > 0);
  }
  const single = raw["photoUrl"];
  if (typeof single === "string" && single.length > 0) return [single];
  return [];
}

// Picks the best available human-readable address string. RentCast usually
// returns `formattedAddress` but some listing shapes only have `addressLine1`.
function pickAddress(raw: Record<string, unknown>): string {
  return (
    toStringOrNull(raw["formattedAddress"]) ??
    toStringOrNull(raw["addressLine1"]) ??
    toStringOrNull(raw["address"]) ??
    ""
  );
}

// Map a RentCast record (shape varies slightly between endpoints) to our
// ProviderListing contract. `raw` is retained untouched.
export function mapRentCastListing(raw: unknown): ProviderListing {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const externalId = toStringOrNull(r["id"]) ?? pickAddress(r);
  const statusRaw = r["status"] ?? r["listingStatus"];
  return {
    externalId,
    externalSource: PROVIDER_RENTCAST,
    address: pickAddress(r),
    city: toStringOrNull(r["city"]),
    state: toStringOrNull(r["state"]),
    zip: toStringOrNull(r["zipCode"]) ?? toStringOrNull(r["zip"]),
    price: toNumberOrNull(r["price"] ?? r["lastSalePrice"]),
    beds: toNumberOrNull(r["bedrooms"] ?? r["beds"]),
    baths: toNumberOrNull(r["bathrooms"] ?? r["baths"]),
    sqft: toNumberOrNull(r["squareFootage"] ?? r["sqft"]),
    lotSqft: toNumberOrNull(r["lotSize"] ?? r["lotSqft"]),
    status: mapStatus(statusRaw),
    description: toStringOrNull(r["description"]),
    photos: normalizePhotos(r),
    raw,
  };
}

export class RentCastProvider implements RealEstateDataProvider {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, baseUrl: string = RENTCAST_BASE_URL) {
    if (!apiKey) throw new Error("RentCastProvider requires an API key");
    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
  }

  private async request<T = unknown>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          "X-Api-Key": this.apiKey,
          Accept: "application/json",
        },
      });
      logger.info(
        { provider: "rentcast", endpoint: path, status: res.status },
        "rentcast request",
      );
      if (res.status === 404) {
        // Signal not-found to callers that care (getListing).
        throw new RentCastNotFoundError(path);
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(
          `RentCast ${res.status} ${res.statusText} for ${path}${body ? `: ${body}` : ""}`,
        );
      }
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof RentCastNotFoundError) throw err;
      logger.error({ err, provider: "rentcast", endpoint: path }, "rentcast request failed");
      throw err;
    }
  }

  async searchByAddress(q: string): Promise<ProviderListing[]> {
    const query = q.trim();
    if (!query) return [];
    const path = `/properties?address=${encodeURIComponent(query)}`;
    const data = await this.request<unknown>(path);
    return coerceListArray(data).map(mapRentCastListing);
  }

  async getListing(externalId: string): Promise<ProviderListing | null> {
    const id = externalId.trim();
    if (!id) return null;
    try {
      const data = await this.request<unknown>(`/properties/${encodeURIComponent(id)}`);
      // Single-listing endpoints may return an object or a single-element array.
      const first = Array.isArray(data) ? data[0] : data;
      if (!first || typeof first !== "object") return null;
      return mapRentCastListing(first);
    } catch (err) {
      if (err instanceof RentCastNotFoundError) return null;
      throw err;
    }
  }

  async searchListings(filters: ListingFilters): Promise<ProviderListing[]> {
    const params = new URLSearchParams();
    if (filters.city) params.set("city", filters.city);
    if (filters.state) params.set("state", filters.state);
    if (filters.zip) params.set("zipCode", filters.zip);
    if (filters.priceMin !== undefined) params.set("priceMin", String(filters.priceMin));
    if (filters.priceMax !== undefined) params.set("priceMax", String(filters.priceMax));
    if (filters.bedsMin !== undefined) params.set("bedrooms", String(filters.bedsMin));
    if (filters.bathsMin !== undefined) params.set("bathrooms", String(filters.bathsMin));
    const qs = params.toString();
    const path = `/listings/sale${qs ? `?${qs}` : ""}`;
    const data = await this.request<unknown>(path);
    return coerceListArray(data).map(mapRentCastListing);
  }
}

class RentCastNotFoundError extends Error {
  constructor(path: string) {
    super(`RentCast 404 for ${path}`);
    this.name = "RentCastNotFoundError";
  }
}

// RentCast sometimes returns a bare array, sometimes `{ properties: [...] }`
// or `{ listings: [...] }`. Normalize to an array of records.
function coerceListArray(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    for (const key of ["properties", "listings", "results", "data"]) {
      const v = obj[key];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}
