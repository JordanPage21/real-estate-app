import { z } from "zod";
import { prisma } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";
import {
  leadCreateSchema,
  type LeadCreateInput,
} from "@/server/services/leads";

// ---------- Config ----------

const MAX_ROWS = 2000;

// The nine target fields the user can map a CSV column to, plus "skip".
export const MAPPING_TARGETS = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "source",
  "status",
  "budgetMin",
  "budgetMax",
  "notes",
  "skip",
] as const;

export type MappingTarget = (typeof MAPPING_TARGETS)[number];

// ---------- Input schema ----------

export const leadsCsvImportSchema = z.object({
  csv: z.string().min(1).max(500_000),
  mapping: z.record(
    z.string(),
    z.enum([
      "firstName",
      "lastName",
      "email",
      "phone",
      "source",
      "status",
      "budgetMin",
      "budgetMax",
      "notes",
      "skip",
    ]),
  ),
});

export type LeadsCsvImportInput = z.infer<typeof leadsCsvImportSchema>;

// ---------- Output types ----------

export type ParsedRow = { rowIndex: number; data: LeadCreateInput };
export type RowError = { rowIndex: number; message: string };

// ---------- CSV parser ----------

/**
 * Inline CSV parser. Supports:
 *  - `,` separator
 *  - `\r\n` and `\n` line endings
 *  - double-quoted fields with `""` as escaped quote
 *  - quoted fields containing commas and newlines
 *  - unquoted fields are trimmed
 *
 * Not supported: custom delimiters, BOM stripping beyond the leading `﻿`,
 * comments, or lenient recovery from malformed quoting.
 */
export function parseCsv(text: string): { header: string[]; rows: string[][] } {
  // Strip a leading UTF-8 BOM if present.
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  const records: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  let i = 0;
  const len = input.length;

  // When we're in an unquoted field we accumulate raw chars, then trim on finalize.
  // When we're in a quoted field we accumulate the literal content (no trim).
  let quotedField = false;

  const finalizeField = () => {
    row.push(quotedField ? field : field.trim());
    field = "";
    quotedField = false;
  };

  const finalizeRow = () => {
    records.push(row);
    row = [];
  };

  while (i < len) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        // Lookahead for escaped quote `""`.
        if (i + 1 < len && input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        // Closing quote.
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }

    // Not in quotes.
    if (ch === '"') {
      // Opening quote must be at the start of a field (no content yet, other than
      // whitespace we can ignore for unquoted fields but since quoted fields are
      // lead-anchored we only honor it when `field` is empty).
      if (field.length === 0) {
        inQuotes = true;
        quotedField = true;
        i += 1;
        continue;
      }
      // Stray quote mid-field — treat as literal character.
      field += ch;
      i += 1;
      continue;
    }

    if (ch === ",") {
      finalizeField();
      i += 1;
      continue;
    }

    if (ch === "\r") {
      // Handle \r\n and bare \r.
      finalizeField();
      finalizeRow();
      if (i + 1 < len && input[i + 1] === "\n") {
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }

    if (ch === "\n") {
      finalizeField();
      finalizeRow();
      i += 1;
      continue;
    }

    field += ch;
    i += 1;
  }

  // Flush last field/row if input didn't end with a newline. Only emit a trailing
  // row if we actually have content (so a dangling `\n` doesn't become an empty row).
  if (field.length > 0 || row.length > 0) {
    finalizeField();
    finalizeRow();
  }

  // Drop trailing empty rows (e.g. caused by extra blank lines at EOF).
  while (records.length > 0) {
    const last = records[records.length - 1];
    if (last.length === 1 && last[0] === "") records.pop();
    else break;
  }

  if (records.length === 0) {
    return { header: [], rows: [] };
  }

  const [header, ...rows] = records;
  return { header, rows };
}

// ---------- Internal helpers ----------

type FieldName = Exclude<MappingTarget, "skip">;

function emptyToUndef(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Build a partial LeadCreateInput by applying `mapping` to a row.
 * Columns mapped to "skip" (or missing from mapping) are ignored.
 */
function buildRowInput(
  header: string[],
  row: string[],
  mapping: Record<string, MappingTarget>,
): Partial<LeadCreateInput> {
  const out: Partial<LeadCreateInput> = {};

  for (let col = 0; col < header.length; col++) {
    const columnName = header[col];
    const target = mapping[columnName];
    if (!target || target === "skip") continue;

    const rawValue = row[col];
    const value = emptyToUndef(rawValue);
    if (value === undefined) continue;

    const field = target as FieldName;
    switch (field) {
      case "firstName":
      case "lastName":
      case "email":
      case "phone":
      case "source":
      case "notes":
        out[field] = value;
        break;
      case "status":
        // Uppercase-normalize and collapse spaces/hyphens to underscores so
        // "closed won" / "closed-won" / "CLOSED_WON" all match the enum.
        out.status = value
          .trim()
          .toUpperCase()
          .replace(/[\s-]+/g, "_") as LeadCreateInput["status"];
        break;
      case "budgetMin":
      case "budgetMax": {
        // Strip currency symbols, commas, and whitespace to be forgiving.
        const cleaned = value.replace(/[$,\s]/g, "");
        const num = Number(cleaned);
        if (!Number.isFinite(num)) {
          // Leave the raw string — Zod (z.coerce.number()) will fail on NaN
          // and surface a clean per-field error to the UI.
          (out as Record<string, unknown>)[field] = value;
        } else {
          // Round decimals so "1250.50" doesn't trip z.coerce.number().int().
          out[field] = Math.round(num);
        }
        break;
      }
    }
  }

  return out;
}

/**
 * Validate every row; return parsed rows and per-row errors. `rowIndex` is
 * 1-based and counts *data* rows (not counting the header), matching what a
 * user sees in the preview UI.
 */
function parseAndValidate(
  csv: string,
  mapping: Record<string, MappingTarget>,
): { rows: ParsedRow[]; errors: RowError[] } {
  const { header, rows: rawRows } = parseCsv(csv);

  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];

  if (header.length === 0) {
    return { rows, errors: [{ rowIndex: 0, message: "CSV is empty." }] };
  }

  for (let r = 0; r < rawRows.length; r++) {
    const rowIndex = r + 1;
    const rawRow = rawRows[r];

    // Treat a row with every cell blank as "not an error, just skip". This is
    // common when users paste CSV text with stray trailing blank lines.
    const allBlank = rawRow.every((cell) => cell.trim() === "");
    if (allBlank) continue;

    const partial = buildRowInput(header, rawRow, mapping);
    const result = leadCreateSchema.safeParse(partial);
    if (!result.success) {
      // Show the first validation issue — it's usually the most actionable.
      const first = result.error.issues[0];
      const path = first.path.length > 0 ? String(first.path[0]) : "row";
      errors.push({ rowIndex, message: `${path}: ${first.message}` });
      continue;
    }

    rows.push({ rowIndex, data: result.data });
  }

  return { rows, errors };
}

// ---------- Public service API ----------

export async function previewLeadsImport(
  input: LeadsCsvImportInput,
): Promise<{ rows: ParsedRow[]; errors: RowError[] }> {
  const { csv, mapping } = leadsCsvImportSchema.parse(input);
  return withTenant(async () => {
    // withTenant enforces auth + carries a tenant context for any future
    // tenant-bound preview checks (e.g. dedupe against existing leads).
    return parseAndValidate(csv, mapping as Record<string, MappingTarget>);
  });
}

export async function importLeads(
  input: LeadsCsvImportInput,
): Promise<{ createdCount: number; skippedDuplicateCount: number }> {
  const { csv, mapping } = leadsCsvImportSchema.parse(input);

  return withTenant(async (user) => {
    const { rows, errors } = parseAndValidate(
      csv,
      mapping as Record<string, MappingTarget>,
    );

    if (rows.length === 0) {
      throw new Error(
        errors.length > 0
          ? "No valid rows to import. Fix the errors shown in the preview."
          : "No rows to import.",
      );
    }

    // Pre-filter row-count check — reject huge dup-heavy files up front rather
    // than letting them slip through after dedupe shrinks them.
    if (rows.length > MAX_ROWS) {
      throw new Error(`Too many rows: ${rows.length}. Max per import is ${MAX_ROWS}.`);
    }

    // Build dedupe sets from existing leads in this team. The tenant extension
    // on `prisma` filters to the current team automatically.
    const existing = await prisma.lead.findMany({
      select: { email: true, phone: true },
    });
    const emailSet = new Set<string>();
    const phoneSet = new Set<string>();
    for (const e of existing) {
      if (e.email) emailSet.add(e.email.trim().toLowerCase());
      if (e.phone) phoneSet.add(e.phone.trim());
    }

    const accepted: ParsedRow[] = [];
    let skippedDuplicateCount = 0;
    for (const row of rows) {
      const emailNorm = row.data.email?.toString().trim().toLowerCase() || "";
      const phoneNorm = row.data.phone?.toString().trim() || "";

      if (emailNorm && emailSet.has(emailNorm)) {
        skippedDuplicateCount += 1;
        continue;
      }
      if (phoneNorm && phoneSet.has(phoneNorm)) {
        skippedDuplicateCount += 1;
        continue;
      }

      if (emailNorm) emailSet.add(emailNorm);
      if (phoneNorm) phoneSet.add(phoneNorm);
      accepted.push(row);
    }

    if (accepted.length === 0) {
      if (skippedDuplicateCount > 0) {
        throw new Error("All rows were duplicates of existing leads.");
      }
      throw new Error("No valid rows to import.");
    }

    const createdCount = await prisma.$transaction(async (tx) => {
      // teamId is auto-injected by the tenant extension at runtime; we still
      // pass it explicitly here because Prisma's generated types require it.
      const created = await tx.lead.createManyAndReturn({
        data: accepted.map((row) => {
          const data = row.data;
          return {
            teamId: user.teamId,
            firstName: data.firstName.trim(),
            lastName: data.lastName?.toString().trim() || null,
            email: data.email?.toString().trim() || null,
            phone: data.phone?.toString().trim() || null,
            source: data.source?.toString().trim() || null,
            status: data.status ?? "NEW",
            budgetMin: data.budgetMin ?? null,
            budgetMax: data.budgetMax ?? null,
            notes: data.notes ?? null,
            ownerId: data.ownerId ?? null,
          };
        }),
      });

      // Activity is parent-scoped — no teamId on the create input.
      await tx.activity.createMany({
        data: created.map((l) => ({
          leadId: l.id,
          userId: user.id,
          type: "SYSTEM" as const,
          body: "Lead created (CSV import)",
        })),
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "lead.csv_import",
          targetType: "Lead",
          meta: { count: created.length, skippedDuplicateCount },
        },
      });

      return created.length;
    });

    logger.info(
      { teamId: user.teamId, count: createdCount, skippedDuplicateCount },
      "csv import complete",
    );
    return { createdCount, skippedDuplicateCount };
  });
}
