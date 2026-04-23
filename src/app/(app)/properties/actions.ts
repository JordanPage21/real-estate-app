"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createPropertyManual,
  updateProperty,
  deleteProperty,
  saveProviderListing,
  attachPropertyToLead,
  detachPropertyFromLead,
  propertyCreateSchema,
  propertyUpdateSchema,
  providerSaveSchema,
  attachLeadSchema,
  detachLeadSchema,
} from "@/server/services/properties";

function nonEmpty(value: FormDataEntryValue | null): string | null {
  if (value === null) return null;
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

function maybe(value: FormDataEntryValue | null): string | undefined {
  if (value === null) return undefined;
  const str = String(value);
  return str.length > 0 ? str : undefined;
}

export async function createPropertyManualAction(formData: FormData): Promise<void> {
  const parsed = propertyCreateSchema.parse({
    address: nonEmpty(formData.get("address")),
    city: nonEmpty(formData.get("city")),
    state: nonEmpty(formData.get("state")),
    zip: nonEmpty(formData.get("zip")),
    price: maybe(formData.get("price")),
    beds: maybe(formData.get("beds")),
    baths: maybe(formData.get("baths")),
    sqft: maybe(formData.get("sqft")),
    lotSqft: maybe(formData.get("lotSqft")),
    status: nonEmpty(formData.get("status")) ?? undefined,
    description: formData.has("description")
      ? nonEmpty(formData.get("description"))
      : undefined,
  });

  const property = await createPropertyManual(parsed);
  revalidatePath("/properties");
  redirect(`/properties/${property.id}`);
}

export async function updatePropertyAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing property id.");

  const parsed = propertyUpdateSchema.parse({
    id,
    address: formData.has("address") ? nonEmpty(formData.get("address")) ?? undefined : undefined,
    city: formData.has("city") ? nonEmpty(formData.get("city")) : undefined,
    state: formData.has("state") ? nonEmpty(formData.get("state")) : undefined,
    zip: formData.has("zip") ? nonEmpty(formData.get("zip")) : undefined,
    price: formData.has("price") ? maybe(formData.get("price")) : undefined,
    beds: formData.has("beds") ? maybe(formData.get("beds")) : undefined,
    baths: formData.has("baths") ? maybe(formData.get("baths")) : undefined,
    sqft: formData.has("sqft") ? maybe(formData.get("sqft")) : undefined,
    lotSqft: formData.has("lotSqft") ? maybe(formData.get("lotSqft")) : undefined,
    status: formData.has("status") ? nonEmpty(formData.get("status")) ?? undefined : undefined,
    description: formData.has("description") ? nonEmpty(formData.get("description")) : undefined,
  });

  await updateProperty(parsed);
  revalidatePath(`/properties/${id}`);
}

export async function deletePropertyAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing property id.");

  await deleteProperty(id);
  revalidatePath("/properties");
  redirect("/properties");
}

export async function saveProviderListingAction(formData: FormData): Promise<void> {
  const parsed = providerSaveSchema.parse({
    externalId: String(formData.get("externalId") ?? ""),
    externalSource: String(formData.get("externalSource") ?? ""),
  });

  const property = await saveProviderListing(parsed);
  revalidatePath("/properties");
  redirect(`/properties/${property.id}`);
}

export async function attachPropertyToLeadAction(formData: FormData): Promise<void> {
  const parsed = attachLeadSchema.parse({
    propertyId: String(formData.get("propertyId") ?? ""),
    leadId: String(formData.get("leadId") ?? ""),
  });

  await attachPropertyToLead(parsed);
  revalidatePath(`/leads/${parsed.leadId}`);
  revalidatePath(`/properties/${parsed.propertyId}`);
}

export async function detachPropertyFromLeadAction(formData: FormData): Promise<void> {
  const parsed = detachLeadSchema.parse({
    propertyId: String(formData.get("propertyId") ?? ""),
    leadId: String(formData.get("leadId") ?? ""),
  });

  await detachPropertyFromLead(parsed);
  revalidatePath(`/leads/${parsed.leadId}`);
  revalidatePath(`/properties/${parsed.propertyId}`);
}
