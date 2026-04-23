"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createLead, deleteLead, leadCreateSchema } from "@/server/services/leads";

function nonEmpty(value: FormDataEntryValue | null): string | null {
  if (value === null) return null;
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

export async function createLeadAction(formData: FormData) {
  const parsed = leadCreateSchema.parse({
    firstName: nonEmpty(formData.get("firstName")),
    lastName: nonEmpty(formData.get("lastName")),
    email: nonEmpty(formData.get("email")),
    phone: nonEmpty(formData.get("phone")),
    source: nonEmpty(formData.get("source")),
    ownerId: nonEmpty(formData.get("ownerId")),
    status: nonEmpty(formData.get("status")) ?? "NEW",
  });
  const lead = await createLead(parsed);
  revalidatePath("/leads");
  redirect(`/leads/${lead.id}`);
}

export async function deleteLeadAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await deleteLead(id);
  revalidatePath("/leads");
}
