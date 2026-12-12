export interface LectureProgressSnapshot {
  duration: number;
  lastWatchedPosition: number;
  isCompleted: boolean;
  lastUpdatedAt: string;
}

export interface SaveLectureProgressInput {
  batchId: string;
  lectureId: string;
  currentPosition: number;
  duration: number;
  isCompleted: boolean;
}

export function getResumePosition(
  progress: LectureProgressSnapshot | null | undefined,
): number | null {
  if (
    !progress ||
    progress.isCompleted ||
    progress.lastWatchedPosition <= 0 ||
    progress.lastWatchedPosition >= progress.duration
  ) {
    return null;
  }

  return progress.lastWatchedPosition;
}
