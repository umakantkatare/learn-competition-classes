"use client";

import { CalendarClock, Clock3, Info, Video } from "lucide-react";
import type { LiveClassesData } from "@/hooks/live-class/use-live-classes";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LiveClassStatus } from "./live-class-status";

export function LiveClassDetails({
  liveClass,
}: {
  liveClass: LiveClassesData[number];
}) {
  const endTime = new Date(
    new Date(liveClass.scheduledAt).getTime() +
      liveClass.durationMinutes * 60_000,
  );

  return (
    <Dialog>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" className="w-full" />}
      >
        <Info className="size-4" /> Details
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Live Class Details</DialogTitle>
          <DialogDescription>Schedule and session information.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Session status</span>
            <LiveClassStatus status={liveClass.status} />
          </div>
          <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Provider</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium">
                <Video className="size-4" />
                {liveClass.provider}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Duration</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium">
                <Clock3 className="size-4" />
                {liveClass.durationMinutes} minutes
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Scheduled at</dt>
              <dd className="mt-1 flex items-start gap-2 font-medium">
                <CalendarClock className="mt-0.5 size-4 shrink-0" />
                {new Intl.DateTimeFormat(undefined, {
                  dateStyle: "long",
                  timeStyle: "short",
                }).format(new Date(liveClass.scheduledAt))}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Calculated end time</dt>
              <dd className="mt-1 font-medium">
                {new Intl.DateTimeFormat(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(endTime)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">Batch</dt>
              <dd className="mt-1 break-words font-medium">{liveClass.batchName}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">Subject</dt>
              <dd className="mt-1 break-words font-medium">{liveClass.subjectName}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">Chapter / Topic</dt>
              <dd className="mt-1 break-words font-medium">{liveClass.chapterTitle}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">Lecture</dt>
              <dd className="mt-1 break-words font-medium">{liveClass.lectureTitle}</dd>
            </div>
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-muted-foreground">Assigned Teacher</dt>
              <dd className="mt-1 break-words font-medium">{liveClass.teacherName}</dd>
            </div>
          </dl>
        </div>
      </DialogContent>
    </Dialog>
  );
}
