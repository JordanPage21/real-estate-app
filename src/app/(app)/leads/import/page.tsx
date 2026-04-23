import Link from "next/link";
import { CsvPreview } from "@/components/leads/csv-preview";

export default function LeadsImportPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Import Leads from CSV</h1>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            Paste a CSV below, map its columns to lead fields, preview, then
            import. Max 2,000 rows per import.
          </p>
        </div>
        <Link
          href="/leads"
          className="text-sm text-[var(--color-primary)] underline-offset-4 hover:underline"
        >
          Back to leads
        </Link>
      </div>

      <CsvPreview />
    </div>
  );
}
