"use server";

import { revalidatePath } from "next/cache";
import { changeLeadStatus, leadStatusSchema } from "@/server/services/leads";

export async function moveLeadStatusAction(id: string, status: string) {
  const input = leadStatusSchema.parse({ id, status });
  await changeLeadStatus(input);
  revalidatePath("/leads/pipeline");
  revalidatePath("/leads");
  return { ok: true as const };
}
