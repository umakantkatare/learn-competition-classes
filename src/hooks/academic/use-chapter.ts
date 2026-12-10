"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createChapterAction,
  getChaptersByBatchAndSubjectAction,
  getChaptersBySubjectAction,
} from "@/actions/academic/chapter-actions";
import { ActionError, unwrapActionResult } from "@/helper/errors/action-error";
import { liveClassScheduleOptionsKeys } from "@/hooks/live-class/use-live-class-options";

export type ChaptersBySubjectData = NonNullable<
  Awaited<ReturnType<typeof getChaptersBySubjectAction>>["data"]
>;
export type CreateChapterInput = Parameters<typeof createChapterAction>[0];

export const chapterKeys = {
  all: ["chapters"] as const,
  bySubject: (subjectId: string) =>
    [...chapterKeys.all, "subject", subjectId] as const,
  byBatchAndSubject: (batchId: string, subjectId: string) =>
    [...chapterKeys.all, "batch", batchId, "subject", subjectId] as const,
};

export function useChaptersBySubject(subjectId?: string) {
  const normalizedSubjectId = subjectId?.trim() ?? "";

  return useQuery<ChaptersBySubjectData, ActionError>({
    queryKey: chapterKeys.bySubject(normalizedSubjectId),
    enabled: Boolean(normalizedSubjectId),
    staleTime: 60_000,
    queryFn: async () => {
      if (!normalizedSubjectId) {
        throw new ActionError("Subject ID is required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getChaptersBySubjectAction(normalizedSubjectId);
      return unwrapActionResult(result, "Failed to fetch chapters.");
    },
  });
}

export function useChaptersByBatchAndSubject(
  batchId?: string,
  subjectId?: string,
) {
  const normalizedBatchId = batchId?.trim() ?? "";
  const normalizedSubjectId = subjectId?.trim() ?? "";

  return useQuery<ChaptersBySubjectData, ActionError>({
    queryKey: chapterKeys.byBatchAndSubject(
      normalizedBatchId,
      normalizedSubjectId,
    ),
    enabled: Boolean(normalizedBatchId && normalizedSubjectId),
    staleTime: 60_000,
    queryFn: async () => {
      if (!normalizedBatchId || !normalizedSubjectId) {
        throw new ActionError("Batch and subject IDs are required.", {
          code: "INVALID_INPUT",
          status: 400,
        });
      }

      const result = await getChaptersByBatchAndSubjectAction(
        normalizedBatchId,
        normalizedSubjectId,
      );
      return unwrapActionResult(result, "Failed to fetch chapters.");
    },
  });
}

type CreateChapterForScheduleInput = Pick<
  CreateChapterInput,
  "subjectId" | "title"
> & {
  batchId: string;
};

export function useCreateChapterForSchedule() {
  const queryClient = useQueryClient();

  return useMutation<
    NonNullable<Awaited<ReturnType<typeof createChapterAction>>["data"]>,
    ActionError,
    CreateChapterForScheduleInput
  >({
    mutationFn: async (input) => {
      const result = await createChapterAction({
        batchId: input.batchId,
        subjectId: input.subjectId,
        title: input.title,
      });
      return unwrapActionResult(result, "Failed to create chapter.");
    },
    onSuccess: async (chapter, { batchId, subjectId }) => {
      toast.success("Chapter created successfully.");
      const chapterQueryKey = chapterKeys.byBatchAndSubject(
        batchId,
        subjectId,
      );
      queryClient.setQueryData<ChaptersBySubjectData>(
        chapterQueryKey,
        (existing) =>
          existing?.some((item) => item.id === chapter.id)
            ? existing
            : [...(existing ?? []), chapter].sort(
                (left, right) => left.sortOrder - right.sortOrder,
              ),
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: chapterQueryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: liveClassScheduleOptionsKeys.byBatch(batchId),
        }),
      ]);
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create chapter.");
    },
  });
}