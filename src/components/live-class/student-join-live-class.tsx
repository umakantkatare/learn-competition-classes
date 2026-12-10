"use client";

import { useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useStudentJoinConfig, type StudentJoinConfigData } from "@/hooks/live-class/use-student-join-config";
import type { LiveClassesData } from "@/hooks/live-class/use-live-classes";
import { Button } from "@/components/ui/button";
import { LiveClassMeeting } from "./live-class-meeting";

export function StudentJoinLiveClass({ liveClass }: { liveClass: LiveClassesData[number] }) {
  const session = authClient.useSession();
  const mutation = useStudentJoinConfig();
  const [config, setConfig] = useState<StudentJoinConfigData | null>(null);

  if (session.data?.user.role !== "student" || liveClass.status !== "LIVE") {
    return null;
  }

  if (config) {
    return (
      <div className="fixed inset-0 z-50 overflow-auto bg-background">
        <LiveClassMeeting
          {...config}
          userName={session.data.user.name || "Student"}
          onRetry={() => setConfig(null)}
        />
      </div>
    );
  }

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
        ) : (
          <LogIn className="size-4" />
        )}
        {mutation.isPending ? "Joining..." : "Join class"}
      </Button>
      {mutation.error && (
        <p role="alert" className="col-span-full text-sm text-destructive">
          {mutation.error.message}
        </p>
      )}
    </>
  );
}
