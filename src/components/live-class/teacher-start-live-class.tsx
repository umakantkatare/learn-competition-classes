"use client";

import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useStartLiveClass, type TeacherStartLiveClassData } from "@/hooks/live-class/use-start-live-class";
import type { LiveClassesData } from "@/hooks/live-class/use-live-classes";
import { Button } from "@/components/ui/button";
import { LiveClassMeeting } from "./live-class-meeting";

export function TeacherStartLiveClass({ liveClass }: { liveClass: LiveClassesData[number] }) {
  const session = authClient.useSession();
  const mutation = useStartLiveClass();
  const [config, setConfig] = useState<TeacherStartLiveClassData | null>(null);

  if (session.data?.user.role !== "teacher" || liveClass.status !== "CREATED") {
    return null;
  }

  if (config) {
    return (
      <div className="fixed inset-0 z-50 overflow-auto bg-background">
        <LiveClassMeeting
          {...config}
          password=""
          userName={session.data.user.name || "Teacher"}
        />
      </div>
    );
  }

  async function handleStart() {
    if (mutation.isPending) return;
    const result = await mutation.mutateAsync(liveClass.id);
    setConfig(result);
  }

  return (
    <Button type="button" size="sm" className="w-full" onClick={handleStart} disabled={mutation.isPending}>
      {mutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
      Start class
    </Button>
  );
}
