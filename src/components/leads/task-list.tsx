"use client";

import { useRef, useState, useTransition } from "react";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";
import type { LeadWithRelations } from "@/server/services/leads";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createTaskAction,
  toggleTaskAction,
  deleteTaskAction,
} from "@/app/(app)/leads/[id]/actions";

type TeamMember = { id: string; name: string | null; email: string };
type Tasks = LeadWithRelations["tasks"];
type Task = Tasks[number];

interface TaskListProps {
  leadId: string;
  tasks: Tasks;
  teamMembers: TeamMember[];
}

export function TaskList({ leadId, tasks, teamMembers }: TaskListProps) {
  const [isCreating, startCreate] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const open = tasks.filter((t) => !t.doneAt);
  const done = tasks.filter((t) => t.doneAt);

  function handleCreate(formData: FormData) {
    startCreate(async () => {
      await createTaskAction(formData);
      formRef.current?.reset();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tasks</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form ref={formRef} action={handleCreate} className="space-y-2">
          <input type="hidden" name="leadId" value={leadId} />
          <Input name="title" placeholder="New task…" required disabled={isCreating} />
          <div className="flex gap-2">
            <Input
              name="dueAt"
              type="datetime-local"
              className="flex-1"
              disabled={isCreating}
            />
            <select
              name="userId"
              defaultValue=""
              disabled={isCreating}
              className="h-10 min-w-0 flex-1 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm"
            >
              <option value="">Unassigned</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name ?? m.email}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" size="sm" disabled={isCreating} className="w-full">
            {isCreating ? "Adding…" : "Add task"}
          </Button>
        </form>

        <div className="space-y-3">
          <TaskGroup
            title="Open"
            tasks={open}
            leadId={leadId}
            emptyText="No open tasks."
          />
          {done.length > 0 && (
            <TaskGroup title="Done" tasks={done} leadId={leadId} strike />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function TaskGroup({
  title,
  tasks,
  leadId,
  strike,
  emptyText,
}: {
  title: string;
  tasks: Tasks;
  leadId: string;
  strike?: boolean;
  emptyText?: string;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {title}
      </h3>
      {tasks.length === 0 ? (
        emptyText ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">{emptyText}</p>
        ) : null
      ) : (
        <ul className="space-y-1.5">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} leadId={leadId} strike={strike} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskRow({
  task,
  leadId,
  strike,
}: {
  task: Task;
  leadId: string;
  strike?: boolean;
}) {
  const [togglePending, startToggle] = useTransition();
  const [deletePending, startDelete] = useTransition();
  const [checked, setChecked] = useState(Boolean(task.doneAt));

  const now = new Date();
  const dueAt = task.dueAt ? new Date(task.dueAt) : null;
  const isOverdue = !task.doneAt && dueAt !== null && dueAt < now;
  const assignee = task.user?.name ?? task.user?.email ?? null;

  function handleToggle(next: boolean) {
    setChecked(next);
    const fd = new FormData();
    fd.set("id", task.id);
    fd.set("leadId", leadId);
    fd.set("done", next ? "true" : "false");
    startToggle(async () => {
      await toggleTaskAction(fd);
    });
  }

  function handleDelete() {
    const fd = new FormData();
    fd.set("id", task.id);
    fd.set("leadId", leadId);
    startDelete(async () => {
      await deleteTaskAction(fd);
    });
  }

  return (
    <li className="flex items-start gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-[var(--color-muted)]/40">
      <input
        type="checkbox"
        checked={checked}
        disabled={togglePending}
        onChange={(e) => handleToggle(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-input)]"
      />
      <div className="min-w-0 flex-1">
        <p className={strike ? "line-through text-[var(--color-muted-foreground)]" : ""}>
          {task.title}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--color-muted-foreground)]">
          {dueAt && (
            <span
              className={
                isOverdue
                  ? "text-[var(--color-destructive)] font-medium"
                  : ""
              }
            >
              Due {format(dueAt, "PP p")}
            </span>
          )}
          {assignee && <span>· {assignee}</span>}
        </div>
      </div>
      <button
        type="button"
        onClick={handleDelete}
        disabled={deletePending}
        className="shrink-0 rounded p-1 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-destructive)] disabled:opacity-50"
        aria-label="Delete task"
      >
        <Trash2 size={14} />
      </button>
    </li>
  );
}
