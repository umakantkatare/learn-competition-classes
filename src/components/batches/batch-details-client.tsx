"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BatchDetails } from "@/components/batches/batch-details";
import { Button } from "@/components/ui/button";
import { useEnrollInFreeBatch } from "@/hooks/academic/use-enrollment";
import type { BatchDetailData } from "@/hooks/academic/use-batches";

export function BatchDetailsClient({ batch }: { batch: BatchDetailData }) {
  const router = useRouter();
  const freeEnrollment = useEnrollInFreeBatch();

  return (
    <div className="space-y-4">
      <div className="mx-auto w-full max-w-7xl px-4 md:px-6">
        <Button
          variant="ghost"
          className="-ml-3"
          onClick={() => router.push("/batches")}
        >
          <ArrowLeft className="mr-2 size-4" />
          Back to batches
        </Button>
      </div>

      <BatchDetails
        batch={batch}
        onEnroll={async () => {
          try {
            await freeEnrollment.mutateAsync(batch.id);
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : "Failed to enroll in batch.",
            );
          }
        }}
      />
    </div>
  );
}
