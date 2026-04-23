import Link from "next/link";
import { notFound } from "next/navigation";
import { getProperty } from "@/server/services/properties";
import { PropertyDetail } from "@/components/properties/property-detail";

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let property;
  try {
    property = await getProperty(id);
  } catch {
    notFound();
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <Link
          href="/properties"
          className="text-sm text-[var(--color-muted-foreground)] hover:underline"
        >
          ← Back to properties
        </Link>
      </div>

      <PropertyDetail property={property} />
    </div>
  );
}
