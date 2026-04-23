"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { LeadStatus } from "@prisma/client";
import type { PipelineLead } from "@/server/services/leads";
import { PipelineCard } from "@/components/leads/pipeline-card";
import { moveLeadStatusAction } from "@/app/(app)/leads/pipeline/actions";

const COLUMN_ORDER: LeadStatus[] = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SHOWING",
  "OFFER",
  "CLOSED_WON",
  "CLOSED_LOST",
];

const COLUMN_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  SHOWING: "Showing",
  OFFER: "Offer",
  CLOSED_WON: "Closed · Won",
  CLOSED_LOST: "Closed · Lost",
};

type BoardState = Record<LeadStatus, PipelineLead[]>;

function cloneBoard(board: BoardState): BoardState {
  return COLUMN_ORDER.reduce((acc, status) => {
    acc[status] = [...board[status]];
    return acc;
  }, {} as BoardState);
}

function findLead(board: BoardState, id: string): { lead: PipelineLead; status: LeadStatus } | null {
  for (const status of COLUMN_ORDER) {
    const lead = board[status].find((l) => l.id === id);
    if (lead) return { lead, status };
  }
  return null;
}

export function PipelineBoard({ initial }: { initial: BoardState }) {
  const [board, setBoard] = useState<BoardState>(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const sensors = useSensors(
    // Require a small drag threshold so clicks on the card's title-link still work.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveId(null);
      const { active, over } = event;
      if (!over) return;

      const leadId = String(active.id);
      const targetStatus = String(over.id) as LeadStatus;
      if (!COLUMN_ORDER.includes(targetStatus)) return;

      const found = findLead(board, leadId);
      if (!found) return;
      if (found.status === targetStatus) return;

      const previousBoard = board;
      const nextBoard = cloneBoard(board);
      nextBoard[found.status] = nextBoard[found.status].filter((l) => l.id !== leadId);
      nextBoard[targetStatus] = [
        { ...found.lead, status: targetStatus, updatedAt: new Date() },
        ...nextBoard[targetStatus],
      ];
      setBoard(nextBoard);

      startTransition(async () => {
        try {
          await moveLeadStatusAction(leadId, targetStatus);
          setErrorMessage(null);
        } catch (err: unknown) {
          // Revert on failure.
          setBoard(previousBoard);
          const msg = err instanceof Error ? err.message : "Could not update lead status.";
          setErrorMessage(msg);
        }
      });
    },
    [board],
  );

  const activeLead = useMemo(() => {
    if (!activeId) return null;
    return findLead(board, activeId)?.lead ?? null;
  }, [activeId, board]);

  return (
    <div className="flex flex-1 flex-col gap-3">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-destructive)]"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            className="text-xs underline"
            onClick={() => setErrorMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="flex flex-1 gap-4 overflow-x-auto pb-4">
          {COLUMN_ORDER.map((status) => (
            <Column
              key={status}
              status={status}
              leads={board[status]}
              activeId={activeId}
            />
          ))}
        </div>

        <DragOverlay>
          {activeLead ? (
            <div className="rotate-1 opacity-90">
              <PipelineCard lead={activeLead} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Column({
  status,
  leads,
  activeId,
}: {
  status: LeadStatus;
  leads: PipelineLead[];
  activeId: string | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div className="flex min-w-[280px] max-w-[320px] shrink-0 flex-col">
      <div className="flex items-center justify-between rounded-t-md bg-[var(--color-muted)] px-3 py-2">
        <h2 className="text-sm font-semibold">{COLUMN_LABELS[status]}</h2>
        <span className="text-xs text-[var(--color-muted-foreground)]">{leads.length}</span>
      </div>
      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-2 rounded-b-md border border-t-0 border-[var(--color-border)] p-2 transition-colors ${
          isOver ? "bg-[var(--color-accent)]" : "bg-[var(--color-background)]"
        }`}
      >
        {leads.length === 0 && (
          <div className="flex min-h-[64px] items-center justify-center rounded-md border border-dashed border-[var(--color-border)] text-xs text-[var(--color-muted-foreground)]">
            Drop here
          </div>
        )}
        {leads.map((lead) => (
          <DraggableCard key={lead.id} lead={lead} isActive={activeId === lead.id} />
        ))}
      </div>
    </div>
  );
}

function DraggableCard({ lead, isActive }: { lead: PipelineLead; isActive: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cursor-grab active:cursor-grabbing ${
        isDragging || isActive ? "opacity-40" : "opacity-100"
      }`}
    >
      <PipelineCard lead={lead} />
    </div>
  );
}
