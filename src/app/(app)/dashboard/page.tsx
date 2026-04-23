import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { withTenant } from "@/lib/acl";
import { prisma } from "@/server/db";

export default async function DashboardPage() {
  const counts = await withTenant(async () => ({
    leads: await prisma.lead.count(),
    properties: await prisma.property.count(),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Active leads</CardDescription>
            <CardTitle className="text-3xl">{counts.leads}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Properties</CardDescription>
            <CardTitle className="text-3xl">{counts.properties}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Upcoming showings</CardDescription>
            <CardTitle className="text-3xl">—</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-[var(--color-muted-foreground)]">
            Coming in phase 3.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Pipeline value</CardDescription>
            <CardTitle className="text-3xl">—</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-[var(--color-muted-foreground)]">
            Coming in phase 6.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
