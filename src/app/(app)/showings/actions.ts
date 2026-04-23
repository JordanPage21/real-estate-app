"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createShowing,
  updateShowing,
  deleteShowing,
  ShowingConflictError,
  showingCreateSchema,
  showingUpdateSchema,
  showingIdSchema,
} from "@/server/services/showings";

function strVal(v: FormDataEntryValue | null): string | undefined {
  if (v === null) return undefined;
  const s = String(v);
  return s.length > 0 ? s : undefined;
}

function boolVal(v: FormDataEntryValue | null): boolean {
  return v !== null && String(v) !== "";
}

export async function createShowingAction(formData: FormData): Promise<void> {
  const parsed = showingCreateSchema.parse({
    leadId: strVal(formData.get("leadId")),
    propertyId: strVal(formData.get("propertyId")),
    agentId: strVal(formData.get("agentId")),
    startAt: strVal(formData.get("startAt")),
    endAt: strVal(formData.get("endAt")),
    notes: formData.has("notes") ? strVal(formData.get("notes")) ?? null : undefined,
    force: boolVal(formData.get("force")),
  });

  let created;
  try {
    created = await createShowing(parsed);
  } catch (err) {
    if (err instanceof ShowingConflictError) {
      redirect(`/showings/new?error=${encodeURIComponent(err.message)}`);
    }
    throw err;
  }

  revalidatePath("/showings");
  redirect(`/showings/${created.id}`);
}

export async function updateShowingAction(formData: FormData): Promise<void> {
  const id = strVal(formData.get("id"));
  if (!id) throw new Error("Missing showing id.");

  const parsed = showingUpdateSchema.parse({
    id,
    leadId: strVal(formData.get("leadId")),
    propertyId: strVal(formData.get("propertyId")),
    agentId: strVal(formData.get("agentId")),
    startAt: strVal(formData.get("startAt")),
    endAt: strVal(formData.get("endAt")),
    status: strVal(formData.get("status")),
    notes: formData.has("notes") ? strVal(formData.get("notes")) ?? null : undefined,
    force: boolVal(formData.get("force")),
  });

  try {
    await updateShowing(parsed);
  } catch (err) {
    if (err instanceof ShowingConflictError) {
      redirect(
        `/showings/${id}?edit=1&error=${encodeURIComponent(err.message)}`,
      );
    }
    throw err;
  }

  revalidatePath("/showings");
  revalidatePath(`/showings/${id}`);
  redirect(`/showings/${id}`);
}

export async function deleteShowingAction(formData: FormData): Promise<void> {
  const { id } = showingIdSchema.parse({
    id: strVal(formData.get("id")),
  });

  await deleteShowing(id);
  revalidatePath("/showings");
  redirect("/showings");
}
