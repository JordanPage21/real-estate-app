"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { EventInput } from "@fullcalendar/core";
import { Card, CardContent } from "@/components/ui/card";
import type { ShowingCalendarEvent } from "@/server/services/showings";

const STATUS_COLORS: Record<ShowingCalendarEvent["status"], string> = {
  SCHEDULED: "hsl(222 84% 55%)",
  CONFIRMED: "hsl(160 84% 39%)",
  COMPLETED: "hsl(215 16% 47%)",
  CANCELED: "hsl(0 84% 60%)",
};

export function CalendarView({ events }: { events: ShowingCalendarEvent[] }) {
  const router = useRouter();

  const mapped: EventInput[] = useMemo(
    () =>
      events.map((event) => {
        const color = STATUS_COLORS[event.status];
        return {
          id: event.id,
          title: event.title,
          start: event.start,
          end: event.end,
          url: event.url,
          backgroundColor: color,
          borderColor: color,
          textColor: "#ffffff",
          extendedProps: {
            status: event.status,
            agentId: event.agentId,
            leadId: event.leadId,
            propertyId: event.propertyId,
          },
        };
      }),
    [events],
  );

  return (
    <Card>
      <CardContent className="p-4">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          events={mapped}
          eventClick={(info) => {
            info.jsEvent.preventDefault();
            if (info.event.url) {
              router.push(info.event.url);
            }
          }}
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          nowIndicator
          height="auto"
          allDaySlot={false}
          slotMinTime="07:00:00"
          slotMaxTime="21:00:00"
        />
      </CardContent>
    </Card>
  );
}

export default CalendarView;
