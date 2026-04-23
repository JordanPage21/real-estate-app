import { signOut } from "@/server/auth";
import { Button } from "@/components/ui/button";

export function Topbar({ userEmail }: { userEmail: string }) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }
  return (
    <header className="flex h-16 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-background)] px-6">
      <div className="text-sm text-[var(--color-muted-foreground)]">{userEmail}</div>
      <form action={doSignOut}>
        <Button variant="outline" size="sm" type="submit">
          Sign out
        </Button>
      </form>
    </header>
  );
}
