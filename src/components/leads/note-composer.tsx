"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { addNoteAction } from "@/app/(app)/leads/[id]/actions";

export function NoteComposer({ leadId }: { leadId: string }) {
  const [body, setBody] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    const trimmed = String(formData.get("body") ?? "").trim();
    if (!trimmed) {
      setError("Note cannot be empty.");
      return;
    }
    startTransition(async () => {
      try {
        await addNoteAction(formData);
        setBody("");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not add note.");
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add note</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={handleSubmit} className="space-y-3">
          <input type="hidden" name="leadId" value={leadId} />
          <textarea
            name="body"
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a note about this lead…"
            disabled={isPending}
            className="flex w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
          />
          {error && (
            <p className="text-sm text-[var(--color-destructive)]">{error}</p>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={isPending || body.trim().length === 0}>
              {isPending ? "Adding…" : "Add note"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
