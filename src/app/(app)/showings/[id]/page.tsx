import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShowingForm } from "@/components/showings/showing-form";
import { deleteShowingAction } from "@/app/(app)/showings/actions";
import {
  getShowing,
  type ShowingStatus,
  type ShowingWithRelations,
} from "@/server/services/showings";
import { listLeads, listTeamMembers } from "@/server/services/leads";
import { listProperties } from "@/server/services/properties";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

const STATUS_STYLES: Record<ShowingStatus, string> = {
  SCHEDULED:
    "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]",
  CONFIRMED: "bg-emerald-600 text-white",
  COMPLETED:
    "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
  CANCELED:
    "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)]",
};

function leadName(lead: ShowingWithRelations["lead"]): string {
  const name = [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim();
  return name || "Lead";
}

function NotFoundCard() {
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
      <Card className="flex flex-col items-center justify-center p-12 text-center">
        <CardContent className="flex flex-col items-center gap-3 p-0">
          <CardTitle className="text-lg">Showing not found</CardTitle>
          <CardDescription>
            It may have been deleted, or you don&apos;t have access.
          </CardDescription>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function ShowingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  let showing: ShowingWithRelations;
  try {
    showing = await getShowing(id);
  } catch {
    return <NotFoundCard />;
  }

  const isEdit = firstParam(sp.edit) === "1";
  const errorFromQs = firstParam(sp.error) ?? null;

  if (isEdit) {
    const [leadsResult, propertiesResult, members] = await Promise.all([
      listLeads({ page: 1, pageSize: 200 }),
      listProperties({ page: 1, pageSize: 200 }),
      listTeamMembers(),
    ]);

    return (
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div>
          <Link
            href={`/showings/${showing.id}`}
            className="text-sm text-[var(--color-muted-foreground)] hover:underline"
          >
            ← Back to showing
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Edit showing</CardTitle>
            <CardDescription>
              Update the time, agent, status, or notes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ShowingForm
              mode="edit"
              initial={showing}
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

  const startLabel = showing.startAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const endLabel = showing.endAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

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
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>
                {leadName(showing.lead)} — {showing.property.address}
              </CardTitle>
              <CardDescription>
                {startLabel} → {endLabel}
              </CardDescription>
            </div>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[showing.status]}`}
            >
              {showing.status}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <div className="text-xs text-[var(--color-muted-foreground)]">
                Agent
              </div>
              <div className="text-sm">
                {showing.agent.name ?? showing.agent.email}
              </div>
              {showing.agent.name ? (
                <div className="text-xs text-[var(--color-muted-foreground)]">
                  {showing.agent.email}
                </div>
              ) : null}
            </div>
            <div>
              <div className="text-xs text-[var(--color-muted-foreground)]">
                Lead
              </div>
              <div className="text-sm">
                <Link
                  href={`/leads/${showing.lead.id}`}
                  className="hover:underline"
                >
                  {leadName(showing.lead)}
                </Link>
              </div>
              {showing.lead.email ? (
                <div className="text-xs text-[var(--color-muted-foreground)]">
                  {showing.lead.email}
                </div>
              ) : null}
            </div>
            <div className="md:col-span-2">
              <div className="text-xs text-[var(--color-muted-foreground)]">
                Property
              </div>
              <div className="text-sm">
                <Link
                  href={`/properties/${showing.property.id}`}
                  className="hover:underline"
                >
                  {showing.property.address}
                </Link>
              </div>
            </div>
          </div>

          {showing.notes ? (
            <div>
              <div className="text-xs text-[var(--color-muted-foreground)]">
                Notes
              </div>
              <p className="whitespace-pre-wrap text-sm">{showing.notes}</p>
            </div>
          ) : null}

          <div className="flex items-center gap-3 pt-2">
            <Link
              href={`/showings/${showing.id}?edit=1`}
              className="inline-flex h-10 items-center rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-foreground)] hover:opacity-90"
            >
              Edit
            </Link>
            <form action={deleteShowingAction}>
              <input type="hidden" name="id" value={showing.id} />
              <Button variant="destructive" type="submit">
                Delete
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
