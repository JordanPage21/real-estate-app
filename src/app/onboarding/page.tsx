import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/server/auth";
import { createTeamForUser } from "@/server/services/team";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const Schema = z.object({ name: z.string().min(1).max(100) });

export default async function OnboardingPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.teamId) redirect("/dashboard");

  async function create(formData: FormData) {
    "use server";
    const session = await auth();
    if (!session?.user?.id) redirect("/login");
    // Idempotent: if the user already has a team (double-submit, back button, race),
    // just send them to the dashboard instead of throwing.
    if (session.user.teamId) redirect("/dashboard");
    const parsed = Schema.safeParse({ name: String(formData.get("name") ?? "") });
    if (!parsed.success) throw new Error("Invalid team name.");
    await createTeamForUser(session.user.id, parsed.data.name);
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-muted)] p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Create your team</CardTitle>
          <CardDescription>
            Every user belongs to a team. You can invite others once setup is complete.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={create} className="flex flex-col gap-3">
            <Input
              name="name"
              placeholder="Acme Realty"
              required
              minLength={1}
              maxLength={100}
              autoFocus
            />
            <Button type="submit">Create team</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
