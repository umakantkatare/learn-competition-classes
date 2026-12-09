"use client";

import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useLiveClasses } from "@/hooks/live-class/use-live-classes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LiveClassList } from "@/components/live-class/live-class-list";
import { ScheduleLiveClassForm } from "@/components/live-class/schedule-live-class-form";

type StatusFilter = "all" | "upcoming" | "live" | "completed" | "cancelled";

export default function LiveClassPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [batchId, setBatchId] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const session = authClient.useSession();
  const liveClassesQuery = useLiveClasses();
  const role = session.data?.user.role;
  const canSchedule = role === "admin" || role === "manager";
  const batchIds = liveClassesQuery.data
    ? [...new Set(liveClassesQuery.data.map((liveClass) => liveClass.batchId))]
    : [];

  return (
    <section className="mx-auto w-full max-w-(--max-width-content) space-y-5 p-4 sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Live Classes</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            View scheduled online classes and join or manage sessions according to your role.
          </p>
        </div>
        {canSchedule && (
          <Button type="button" size="lg" className="w-full sm:w-auto" onClick={() => setScheduleOpen(true)}>
            <Plus className="size-4" /> Schedule Class
          </Button>
        )}
      </header>

      <div className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
        <label className="relative block">
          <span className="sr-only">Search live classes</span>
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search class, batch, or lecture"
            className="pl-9"
          />
        </label>

        <label>
          <span className="sr-only">Filter by status</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50"
          >
            <option value="all">All statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>

        <label>
          <span className="sr-only">Filter by batch</span>
          <select
            value={batchId}
            onChange={(event) => setBatchId(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/50"
          >
            <option value="">All batches</option>
            {batchIds.map((id) => (
              <option key={id} value={id}>{id}</option>
            ))}
          </select>
        </label>
      </div>

      {canSchedule && (
        <ScheduleLiveClassForm
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          hideTrigger
        />
      )}

      <LiveClassList
        filters={{ search, status, batchId }}
        hideScheduleTrigger
      />
    </section>
  );
}
