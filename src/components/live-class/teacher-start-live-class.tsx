"use client";

import { useState } from "react";
import { Loader2, LogIn, Play } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  useCompleteLiveClass,
  useConfirmLiveClassStarted,
  useStartLiveClass,
  type TeacherStartLiveClassData,
} from "@/hooks/live-class/use-start-live-class";
import type { LiveClassesData } from "@/hooks/live-class/use-live-classes";
import { Button } from "@/components/ui/button";
import { LiveClassMeeting } from "./live-class-meeting";

export function TeacherStartLiveClass({ liveClass }: { liveClass: LiveClassesData[number] }) {
  const session = authClient.useSession();
  const mutation = useStartLiveClass();
  const confirmMutation = useConfirmLiveClassStarted();
  const completeMutation = useCompleteLiveClass();
  const [config, setConfig] = useState<TeacherStartLiveClassData | null>(null);

  if (session.data?.user.role !== "teacher") {
    return null;
  }

  if (config) {
    return (
      <div className="fixed inset-0 z-50 overflow-auto bg-background">
        <LiveClassMeeting
          {...config}
          userName={session.data.user.name || "Teacher"}
          onConnected={() => confirmMutation.mutateAsync(liveClass.id)}
          onMeetingEnded={() => completeMutation.mutateAsync(liveClass.id)}
          onRetry={() => setConfig(null)}
        />
      </div>
    );
  }

  if (liveClass.status !== "CREATED" && liveClass.status !== "LIVE") {
    return null;
  }

  const isLive = liveClass.status === "LIVE";

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="w-full"
        onClick={() =>
          mutation.mutate(liveClass.id, {
            onSuccess: setConfig,
          })
        }
        disabled={mutation.isPending}
      >
        {mutation.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : isLive ? (
          <LogIn className="size-4" />
        ) : (
          <Play className="size-4" />
        )}
        {mutation.isPending
          ? isLive
            ? "Joining..."
            : "Starting..."
          : isLive
            ? "Join Class"
            : "Start Class"}
      </Button>
      {mutation.error && (
        <p role="alert" className="col-span-full text-sm text-destructive">
          {mutation.error.message}
        </p>
      )}
    </>
  );
}
