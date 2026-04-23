import { requireSession } from "@/lib/acl";
import { prismaUnscoped } from "@/server/db";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  const team = await prismaUnscoped.team.findUnique({
    where: { id: user.teamId },
    select: { name: true },
  });

  return (
    <div className="flex h-screen w-full">
      <Sidebar teamName={team?.name ?? "Team"} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar userEmail={user.email} />
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
