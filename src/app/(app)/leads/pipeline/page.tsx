import Link from "next/link";
import { listPipeline } from "@/server/services/leads";
import { PipelineBoard } from "@/components/leads/pipeline-board";

export default async function PipelinePage() {
  const pipeline = await listPipeline();

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Pipeline</h1>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            Drag a lead between columns to update its status.
          </p>
        </div>
        <Link
          href="/leads/new"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-foreground)] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        >
          Add lead
        </Link>
      </div>

      <PipelineBoard initial={pipeline} />
    </div>
  );
}
