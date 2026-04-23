import { notFound } from "next/navigation";
import Link from "next/link";
import { getLead, listTeamMembers } from "@/server/services/leads";
import { listLeadProperties, listProperties } from "@/server/services/properties";
import { LeadDetail } from "@/components/leads/lead-detail";
import { LeadTimeline } from "@/components/leads/lead-timeline";
import { TaskList } from "@/components/leads/task-list";
import { NoteComposer } from "@/components/leads/note-composer";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let lead;
  try {
    lead = await getLead(id);
  } catch {
    notFound();
  }

  const [teamMembers, savedProperties, library] = await Promise.all([
    listTeamMembers(),
    listLeadProperties(id),
    listProperties({ page: 1, pageSize: 200 }),
  ]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div>
        <Link
          href="/leads"
          className="text-sm text-[var(--color-muted-foreground)] hover:underline"
        >
          ← Back to leads
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <LeadDetail
            lead={lead}
            teamMembers={teamMembers}
            savedProperties={savedProperties}
            propertyLibrary={library.items}
          />
          <NoteComposer leadId={id} />
          <LeadTimeline activities={lead.activities} />
        </div>
        <div className="space-y-6 lg:col-span-1">
          <TaskList leadId={id} tasks={lead.tasks} teamMembers={teamMembers} />
        </div>
      </div>
    </div>
  );
}
