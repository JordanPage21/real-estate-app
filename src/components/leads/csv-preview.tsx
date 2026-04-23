"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  importLeadsAction,
  previewLeadsImportAction,
} from "@/app/(app)/leads/import/actions";

// Keep this list in sync with MAPPING_TARGETS in leads-import.ts.
const TARGET_OPTIONS = [
  { value: "skip", label: "— Skip —" },
  { value: "firstName", label: "First name" },
  { value: "lastName", label: "Last name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "source", label: "Source" },
  { value: "status", label: "Status" },
  { value: "budgetMin", label: "Budget min" },
  { value: "budgetMax", label: "Budget max" },
  { value: "notes", label: "Notes" },
] as const;

type TargetValue = (typeof TARGET_OPTIONS)[number]["value"];

type PreviewResult = Awaited<ReturnType<typeof previewLeadsImportAction>>;
type ImportResult = Awaited<ReturnType<typeof importLeadsAction>>;

// Client-side: parse just the first line of the CSV so we can seed the mapping UI
// with the user's header row. The server re-parses (and re-validates) on submit.
function parseHeaderLine(csv: string): string[] {
  const input = csv.charCodeAt(0) === 0xfeff ? csv.slice(1) : csv;
  const header: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
        continue;
      }
      field += ch;
      continue;
    }
    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      quoted = true;
      continue;
    }
    if (ch === ",") {
      header.push(quoted ? field : field.trim());
      field = "";
      quoted = false;
      continue;
    }
    if (ch === "\r" || ch === "\n") break;
    field += ch;
  }
  header.push(quoted ? field : field.trim());
  return header;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Best-guess mapping from a header column name to one of our target fields.
function guessTarget(headerName: string): TargetValue {
  const n = normalize(headerName);
  const map: Record<string, TargetValue> = {
    firstname: "firstName",
    fname: "firstName",
    givenname: "firstName",
    first: "firstName",
    lastname: "lastName",
    lname: "lastName",
    surname: "lastName",
    familyname: "lastName",
    last: "lastName",
    name: "firstName",
    fullname: "firstName",
    email: "email",
    emailaddress: "email",
    mail: "email",
    phone: "phone",
    phonenumber: "phone",
    mobile: "phone",
    cell: "phone",
    tel: "phone",
    source: "source",
    leadsource: "source",
    channel: "source",
    status: "status",
    stage: "status",
    pipeline: "status",
    budgetmin: "budgetMin",
    minbudget: "budgetMin",
    pricemin: "budgetMin",
    minprice: "budgetMin",
    budgetmax: "budgetMax",
    maxbudget: "budgetMax",
    pricemax: "budgetMax",
    maxprice: "budgetMax",
    notes: "notes",
    note: "notes",
    comment: "notes",
    comments: "notes",
    description: "notes",
  };
  return map[n] ?? "skip";
}

export function CsvPreview() {
  const [csvText, setCsvText] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, TargetValue>>({});
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPreviewing, startPreview] = useTransition();
  const [isImporting, startImport] = useTransition();

  const detectHeaders = () => {
    setErrorMsg(null);
    setPreviewResult(null);
    setImportResult(null);
    if (!csvText.trim()) {
      setHeaders([]);
      setMapping({});
      setErrorMsg("Paste some CSV text first.");
      return;
    }
    const parsed = parseHeaderLine(csvText);
    setHeaders(parsed);
    const next: Record<string, TargetValue> = {};
    for (const h of parsed) {
      next[h] = guessTarget(h);
    }
    setMapping(next);
  };

  const runPreview = () => {
    setErrorMsg(null);
    setImportResult(null);
    if (headers.length === 0) {
      setErrorMsg("Detect headers first.");
      return;
    }
    startPreview(async () => {
      try {
        const result = await previewLeadsImportAction(csvText, mapping);
        setPreviewResult(result);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Preview failed.");
      }
    });
  };

  const runImport = () => {
    setErrorMsg(null);
    if (!previewResult || previewResult.rows.length === 0) return;
    const errorCount = previewResult.errors.length;
    const validCount = previewResult.rows.length;
    if (errorCount > 0) {
      const proceed = window.confirm(
        `${errorCount} row${errorCount === 1 ? "" : "s"} will be skipped because of validation errors. Import the remaining ${validCount} row${validCount === 1 ? "" : "s"}?`,
      );
      if (!proceed) return;
    }
    startImport(async () => {
      try {
        const result = await importLeadsAction(csvText, mapping);
        setImportResult(result);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Import failed.");
      }
    });
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    setCsvText(text);
  };

  const validCount = previewResult?.rows.length ?? 0;
  const errorCount = previewResult?.errors.length ?? 0;

  // Warn if the user hasn't mapped a firstName column — leadCreateSchema requires it.
  const hasFirstName = useMemo(
    () => Object.values(mapping).some((t) => t === "firstName"),
    [mapping],
  );

  const selectClass =
    "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

  if (importResult) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Import complete</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <p>Imported {importResult.createdCount} lead{importResult.createdCount === 1 ? "" : "s"}.</p>
          {importResult.skippedDuplicateCount > 0 ? (
            <p className="text-[var(--color-muted-foreground)]">
              Skipped {importResult.skippedDuplicateCount} duplicate{importResult.skippedDuplicateCount === 1 ? "" : "s"} (existing leads with matching email or phone).
            </p>
          ) : null}
          <div className="flex gap-3">
            <Link
              href="/leads"
              className="text-[var(--color-primary)] underline-offset-4 hover:underline"
            >
              Back to leads
            </Link>
            <button
              type="button"
              className="text-[var(--color-muted-foreground)] underline-offset-4 hover:underline"
              onClick={() => {
                setImportResult(null);
                setPreviewResult(null);
                setCsvText("");
                setHeaders([]);
                setMapping({});
              }}
            >
              Import another batch
            </button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>1. Paste CSV</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <textarea
            className="min-h-40 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
            placeholder={`firstName,lastName,email,phone\nJane,Doe,jane@example.com,555-0100`}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            spellCheck={false}
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
              <span className="underline underline-offset-4">Upload .csv</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onFile(f);
                  e.target.value = "";
                }}
              />
            </label>
            <Button type="button" variant="outline" size="sm" onClick={detectHeaders}>
              Detect headers
            </Button>
          </div>
        </CardContent>
      </Card>

      {headers.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>2. Map columns</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[var(--color-muted-foreground)]">
                    <th className="pb-2 pr-4 font-medium">Source column</th>
                    <th className="pb-2 font-medium">Target field</th>
                  </tr>
                </thead>
                <tbody>
                  {headers.map((h, idx) => (
                    <tr key={`${h}-${idx}`} className="border-t border-[var(--color-border)]">
                      <td className="py-2 pr-4 font-mono text-xs">{h || <em>(empty)</em>}</td>
                      <td className="py-2">
                        <select
                          className={selectClass}
                          value={mapping[h] ?? "skip"}
                          onChange={(e) =>
                            setMapping((m) => ({
                              ...m,
                              [h]: e.target.value as TargetValue,
                            }))
                          }
                        >
                          {TARGET_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!hasFirstName ? (
              <p className="text-xs text-[var(--color-destructive)]">
                At least one column must be mapped to First name.
              </p>
            ) : null}
            <div>
              <Button
                type="button"
                onClick={runPreview}
                disabled={isPreviewing || !hasFirstName}
              >
                {isPreviewing ? "Previewing…" : "Preview"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {errorMsg ? (
        <p className="text-sm text-[var(--color-destructive)]">{errorMsg}</p>
      ) : null}

      {previewResult ? (
        <Card>
          <CardHeader>
            <CardTitle>
              3. Preview — {validCount} valid, {errorCount} error{errorCount === 1 ? "" : "s"}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {validCount > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-[var(--color-muted-foreground)]">
                      <th className="pb-2 pr-3 font-medium">Row</th>
                      <th className="pb-2 pr-3 font-medium">First name</th>
                      <th className="pb-2 pr-3 font-medium">Last name</th>
                      <th className="pb-2 pr-3 font-medium">Email</th>
                      <th className="pb-2 pr-3 font-medium">Phone</th>
                      <th className="pb-2 pr-3 font-medium">Status</th>
                      <th className="pb-2 font-medium">Budget</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewResult.rows.slice(0, 50).map((r) => (
                      <tr
                        key={r.rowIndex}
                        className="border-t border-[var(--color-border)]"
                      >
                        <td className="py-2 pr-3 text-[var(--color-muted-foreground)]">
                          {r.rowIndex}
                        </td>
                        <td className="py-2 pr-3">{r.data.firstName}</td>
                        <td className="py-2 pr-3">{r.data.lastName ?? ""}</td>
                        <td className="py-2 pr-3">{r.data.email ?? ""}</td>
                        <td className="py-2 pr-3">{r.data.phone ?? ""}</td>
                        <td className="py-2 pr-3">{r.data.status ?? "NEW"}</td>
                        <td className="py-2">
                          {r.data.budgetMin ?? ""}
                          {r.data.budgetMin != null || r.data.budgetMax != null ? "–" : ""}
                          {r.data.budgetMax ?? ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {previewResult.rows.length > 50 ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    Showing first 50 of {previewResult.rows.length} valid rows.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                No valid rows to import.
              </p>
            )}

            {errorCount > 0 ? (
              <div>
                <h3 className="mb-2 text-sm font-medium">Errors</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-[var(--color-muted-foreground)]">
                        <th className="pb-2 pr-3 font-medium">Row</th>
                        <th className="pb-2 font-medium">Problem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewResult.errors.slice(0, 50).map((e) => (
                        <tr
                          key={`${e.rowIndex}-${e.message}`}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="py-2 pr-3 text-[var(--color-muted-foreground)]">
                            {e.rowIndex}
                          </td>
                          <td className="py-2 text-[var(--color-destructive)]">
                            {e.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {previewResult.errors.length > 50 ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      Showing first 50 of {previewResult.errors.length} errors.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div>
              <Button
                type="button"
                onClick={runImport}
                disabled={isImporting || validCount === 0}
              >
                {isImporting
                  ? "Importing…"
                  : `Import ${validCount} row${validCount === 1 ? "" : "s"}`}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
