"use client";

import { Badge } from "@/components/ui/badge";

type Status = "CREATED" | "LIVE" | "ENDED" | "CANCELLED" | "FAILED";

const statusStyles: Record<Status, "default" | "secondary" | "outline" | "destructive"> = {
  CREATED: "outline",
  LIVE: "default",
  ENDED: "secondary",
  CANCELLED: "destructive",
  FAILED: "destructive",
};

export function LiveClassStatus({ status }: { status: Status }) {
  return (
    <Badge variant={statusStyles[status]} aria-label={`Status: ${status}`}>
      {status === "CREATED"
        ? "Upcoming"
        : status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}
