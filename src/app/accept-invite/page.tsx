import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { acceptInvite } from "@/server/services/team";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type SearchParams = Promise<{ token?: string }>;

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { token } = await searchParams;
  if (!token) {
    return (
      <Fallback title="Invalid invite" body="This invite link is missing its token." />
    );
  }

  const session = await auth();
  if (!session?.user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/accept-invite?token=${token}`)}`);
  }

  async function accept() {
    "use server";
    const session = await auth();
    if (!session?.user?.id || !session.user.email) redirect("/login");
    await acceptInvite(session.user.id, session.user.email, token!);
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-muted)] p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Accept invite</CardTitle>
          <CardDescription>
            Signed in as {session.user.email}. Accepting will replace your current team membership
            (if any).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={accept}>
            <Button type="submit">Accept invite</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Fallback({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-muted)] p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{body}</CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
