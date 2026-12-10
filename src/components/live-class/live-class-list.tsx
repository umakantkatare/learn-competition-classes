"use client";

import { CalendarClock, Clock3, Video } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useLiveClasses } from "@/hooks/live-class/use-live-classes";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { LiveClassStatus } from "./live-class-status";
import { LiveClassDetails } from "./live-class-details";
import { CancelLiveClassDialog } from "./cancel-live-class-dialog";
import { UpdateLiveClassForm } from "./update-live-class-form";
import { ScheduleLiveClassForm } from "./schedule-live-class-form";
import { TeacherStartLiveClass } from "./teacher-start-live-class";
import { StudentJoinLiveClass } from "./student-join-live-class";

export type LiveClassListFilters = {
  search?: string;
  status?: "all" | "upcoming" | "live" | "completed" | "cancelled";
  batchId?: string;
};

interface LiveClassListProps {
  filters?: LiveClassListFilters;
  hideScheduleTrigger?: boolean;
}

function formatSchedule(value: Date) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatEndTime(value: Date, durationMinutes: number) {
  const end = new Date(new Date(value).getTime() + durationMinutes * 60_000);
  const endTime = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(end);
  const endDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(end);
  const scheduledDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(new Date(value));

  return endDate === scheduledDate ? endTime : `${endTime} (${endDate})`;
}

export function LiveClassList({ filters, hideScheduleTrigger = false }: LiveClassListProps) {
  const query = useLiveClasses();
  const session = authClient.useSession();
  const role = session.data?.user.role;

  if (query.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading live classes">
        {[0, 1, 2].map((item) => (
          <Card key={item}>
            <CardHeader><Skeleton className="h-5 w-2/3" /></CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-9 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (query.isError) {
    return (
      <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm">
        <p className="font-medium">Could not load live classes</p>
        <p className="mt-1 text-muted-foreground">{query.error.message}</p>
        <Button type="button" variant="outline" className="mt-3" onClick={() => query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const canSchedule = role === "admin" || role === "manager";
  const normalizedSearch = filters?.search?.trim().toLowerCase() ?? "";

  const filteredClasses = query.data.filter((liveClass) => {
    if (filters?.batchId && liveClass.batchId !== filters.batchId) return false;

    if (filters?.status && filters.status !== "all") {
      const statusMatches =
        (filters.status === "upcoming" && liveClass.status === "CREATED") ||
        (filters.status === "live" && liveClass.status === "LIVE") ||
        (filters.status === "completed" && liveClass.status === "ENDED") ||
        (filters.status === "cancelled" && liveClass.status === "CANCELLED");
      if (!statusMatches) return false;
    }

    if (normalizedSearch) {
      const searchable = [
        liveClass.id,
        liveClass.batchId,
        liveClass.lectureId,
        liveClass.provider,
        liveClass.status,
      ].join(" ").toLowerCase();
      if (!searchable.includes(normalizedSearch)) return false;
    }

    return true;
  });

  return (
    <div className="space-y-5">
      {canSchedule && !hideScheduleTrigger && (
        <div className="flex justify-end">
          <ScheduleLiveClassForm />
        </div>
      )}

      {filteredClasses.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <Video className="mx-auto size-8 text-muted-foreground" />
          <h2 className="mt-3 font-medium">
            {query.data.length === 0 ? "No live classes scheduled" : "No classes match your filters"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {query.data.length === 0
              ? "Live classes available to you will appear here."
              : "Try changing the search, status, or batch filter."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredClasses.map((liveClass) => (
            <Card key={liveClass.id} className="min-w-0">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="min-w-0 break-words">Live Class</CardTitle>
                  <LiveClassStatus status={liveClass.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="space-y-2 text-sm">
                  <div className="flex items-start gap-2">
                    <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div>
                      <dt className="text-muted-foreground">Scheduled</dt>
                      <dd>{formatSchedule(liveClass.scheduledAt)}</dd>
                      <dt className="mt-1 text-muted-foreground">Ends</dt>
                      <dd>{formatEndTime(liveClass.scheduledAt, liveClass.durationMinutes)}</dd>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock3 className="size-4 shrink-0 text-muted-foreground" />
                    <span>{liveClass.durationMinutes} minutes</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                    <span className="min-w-0 break-words">Batch: {liveClass.batchName}</span>
                    <span className="min-w-0 break-words">Lecture: {liveClass.lectureTitle}</span>
                  </div>
                </dl>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <LiveClassDetails liveClass={liveClass} />
                  {role === "teacher" && (
                    <TeacherStartLiveClass liveClass={liveClass} />
                  )}
                  {role === "student" && (
                    <StudentJoinLiveClass liveClass={liveClass} />
                  )}
                </div>

                {canSchedule && liveClass.status === "CREATED" && (
                  <div className="grid grid-cols-1 gap-2 border-t pt-3 sm:grid-cols-2">
                    <UpdateLiveClassForm liveClass={liveClass} />
                    <CancelLiveClassDialog liveClass={liveClass} />
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
