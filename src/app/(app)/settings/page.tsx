import { requireSession } from "@/lib/acl";

export default async function SettingsPage() {
  const user = await requireSession();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-[var(--color-muted-foreground)]">Email</dt>
        <dd>{user.email}</dd>
        <dt className="text-[var(--color-muted-foreground)]">Role</dt>
        <dd>{user.role}</dd>
        <dt className="text-[var(--color-muted-foreground)]">Team ID</dt>
        <dd className="font-mono text-xs">{user.teamId}</dd>
      </dl>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        Team management, invites, integrations, and audit logs land in phase 6.
      </p>
    </div>
  );
}
