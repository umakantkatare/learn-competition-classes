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
          password=""
          userName={session.data.user.name || "Student"}
        />
      </div>
    );
  }

  async function handleJoin() {
    if (mutation.isPending) return;
    const result = await mutation.mutateAsync(liveClass.id);
    setConfig(result);
  }

  return (
    <Button type="button" size="sm" className="w-full" onClick={handleJoin} disabled={mutation.isPending}>
      {mutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
      Join class
    </Button>
  );
}
