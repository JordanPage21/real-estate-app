"use server";

import { revalidatePath } from "next/cache";
import { importLeads, previewLeadsImport } from "@/server/services/leads-import";

export async function previewLeadsImportAction(
  csv: string,
  mapping: Record<string, string>,
) {
  return previewLeadsImport({
    csv,
    mapping: mapping as Parameters<typeof previewLeadsImport>[0]["mapping"],
  });
}

export async function importLeadsAction(
  csv: string,
  mapping: Record<string, string>,
) {
  const result = await importLeads({
    csv,
    mapping: mapping as Parameters<typeof importLeads>[0]["mapping"],
  });
  revalidatePath("/leads");
  return result;
}
