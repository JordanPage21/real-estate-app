import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createPropertyManualAction } from "@/app/(app)/properties/actions";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING", label: "Pending" },
  { value: "SOLD", label: "Sold" },
  { value: "OFF_MARKET", label: "Off market" },
] as const;

export default function NewPropertyPage() {
  const selectClass =
    "h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <Link
          href="/properties"
          className="text-sm text-[var(--color-muted-foreground)] hover:underline"
        >
          ← Back to properties
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New property</CardTitle>
          <CardDescription>
            Add a property to your team library manually. You can also search external
            listings if the address is on MLS.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={createPropertyManualAction} className="space-y-4">
            <Field label="Address" required>
              <Input name="address" required maxLength={200} autoFocus />
            </Field>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="City">
                <Input name="city" maxLength={120} />
              </Field>
              <Field label="State">
                <Input name="state" maxLength={40} />
              </Field>
              <Field label="Zip">
                <Input name="zip" maxLength={16} />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Price">
                <Input name="price" type="number" min={0} />
              </Field>
              <Field label="Status">
                <select name="status" className={selectClass} defaultValue="ACTIVE">
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Field label="Beds">
                <Input name="beds" type="number" min={0} />
              </Field>
              <Field label="Baths">
                <Input name="baths" type="number" min={0} step="0.5" />
              </Field>
              <Field label="Sqft">
                <Input name="sqft" type="number" min={0} />
              </Field>
              <Field label="Lot sqft">
                <Input name="lotSqft" type="number" min={0} />
              </Field>
            </div>

            <Field label="Description">
              <textarea
                name="description"
                rows={5}
                className="flex w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
              />
            </Field>

            <div className="flex items-center gap-3">
              <Button type="submit">Create property</Button>
              <Link
                href="/properties"
                className="text-sm text-[var(--color-muted-foreground)] hover:underline"
              >
                Cancel
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">
        {label}
        {required && <span className="text-[var(--color-destructive)]"> *</span>}
      </span>
      {children}
    </label>
  );
}
