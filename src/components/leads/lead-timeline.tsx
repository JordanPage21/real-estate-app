import { format, formatDistanceToNow } from "date-fns";
import {
  StickyNote,
  Mail,
  MessageSquare,
  Phone,
  Calendar,
  Sparkles,
} from "lucide-react";
import type { LeadWithRelations } from "@/server/services/leads";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Activities = LeadWithRelations["activities"];
type Activity = Activities[number];

const ICONS = {
  NOTE: StickyNote,
  EMAIL: Mail,
  SMS: MessageSquare,
  CALL: Phone,
  SHOWING: Calendar,
  SYSTEM: Sparkles,
} as const;

const TYPE_LABELS: Record<string, string> = {
  NOTE: "Note",
  EMAIL: "Email",
  SMS: "SMS",
  CALL: "Call",
  SHOWING: "Showing",
  SYSTEM: "System",
};

export function LeadTimeline({ activities }: { activities: Activities }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">No activity yet.</p>
        ) : (
          <ol className="space-y-4">
            {activities.map((a) => (
              <TimelineItem key={a.id} activity={a} />
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

function TimelineItem({ activity }: { activity: Activity }) {
  const Icon = ICONS[activity.type as keyof typeof ICONS] ?? Sparkles;
  const label = TYPE_LABELS[activity.type] ?? activity.type;
  const createdAt = new Date(activity.createdAt);
  const relative = formatDistanceToNow(createdAt, { addSuffix: true });
  const full = format(createdAt, "PP p");
  const authorName = activity.user?.name ?? activity.user?.email ?? "System";

  return (
    <li className="flex gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
        <Icon size={16} />
      </div>
      <div className="flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium">{label}</span>
          <span
            className="text-xs text-[var(--color-muted-foreground)]"
            title={full}
          >
            {relative}
          </span>
        </div>
        {activity.body && (
          <p className="whitespace-pre-wrap text-sm">{activity.body}</p>
        )}
        <p className="text-xs text-[var(--color-muted-foreground)]">{authorName}</p>
      </div>
    </li>
  );
}
