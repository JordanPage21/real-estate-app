import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ShowingForm } from "@/components/showings/showing-form";
import { listLeads, listTeamMembers } from "@/server/services/leads";
import { listProperties } from "@/server/services/properties";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function NewShowingPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const errorFromQs = firstParam(sp.error) ?? null;

  const [leadsResult, propertiesResult, members] = await Promise.all([
    listLeads({ page: 1, pageSize: 200 }),
    listProperties({ page: 1, pageSize: 200 }),
    listTeamMembers(),
  ]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <Link
          href="/showings"
          className="text-sm text-[var(--color-muted-foreground)] hover:underline"
        >
          ← Back to showings
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Schedule showing</CardTitle>
          <CardDescription>
            Pick a lead, property, and agent. Conflicts with the agent&apos;s
            existing showings are blocked unless overridden.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ShowingForm
            mode="create"
            leads={leadsResult.items}
            properties={propertiesResult.items}
            members={members}
            errorMessage={errorFromQs}
          />
        </CardContent>
      </Card>
    </div>
  );
}
