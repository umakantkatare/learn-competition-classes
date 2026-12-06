"use client";

import { useMemo, useState } from "react";
import {
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  BookOpen,
  RefreshCw,
  AlertTriangle,
  Calendar,
} from "lucide-react";

import {
  useGetAllSubjects,
  useDeleteSubject,
  type SubjectsListData,
} from "@/hooks/academic/use-subject";

import SubjectForm from "./subject-form";

// UI Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// --------------------------------------------------
// Types & Helpers
// --------------------------------------------------

type SubjectItem = SubjectsListData[number];

function getSubjectCreatedAt(subject: SubjectItem): string | null {
  if ("createdAt" in subject && subject.createdAt) {
    const date = new Date(subject.createdAt as string | Date);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return null;
}

// --------------------------------------------------
// Subcomponents
// --------------------------------------------------

function SubjectListSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading subjects" aria-busy="true">
      {Array.from({ length: 5 }).map((_, index) => (
        <Skeleton key={index} className="h-14 w-full rounded-md" />
      ))}
    </div>
  );
}

function SubjectEmptyState({ isSearching }: { isSearching: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted">
        <BookOpen className="size-7 text-muted-foreground" />
      </div>

      <div className="space-y-1">
        <h3 className="font-semibold text-foreground">
          {isSearching ? "No matching subjects" : "No subjects yet"}
        </h3>

        <p className="max-w-sm text-sm text-muted-foreground">
          {isSearching
            ? "Try searching with a different subject name."
            : "Subjects will appear here once they are created."}
        </p>
      </div>
    </div>
  );
}

function SubjectErrorState({
  onRetry,
  isFetching,
  message,
}: {
  onRetry: () => void;
  isFetching: boolean;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10">
        <RefreshCw className="size-7 text-destructive" />
      </div>

      <div className="space-y-1">
        <h3 className="font-semibold text-foreground">
          Failed to load subjects
        </h3>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>

      <Button variant="outline" onClick={onRetry} disabled={isFetching}>
        <RefreshCw
          className={`mr-2 size-4 ${isFetching ? "animate-spin" : ""}`}
        />
        {isFetching ? "Retrying..." : "Try again"}
      </Button>
    </div>
  );
}

function DeleteSubjectDialog({
  subject,
  isDeleting,
  onClose,
  onConfirm,
}: {
  subject: SubjectItem | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open={Boolean(subject)}
      onOpenChange={(open) => {
        if (!open && !isDeleting) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="size-5 text-destructive" />
          </div>

          <AlertDialogTitle>Delete Subject?</AlertDialogTitle>

          <AlertDialogDescription>
            Are you sure you want to delete{" "}
            <span className="font-semibold text-foreground">
              {subject?.name}
            </span>
            ? This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting} onClick={onClose}>
            Cancel
          </AlertDialogCancel>

          <AlertDialogAction
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isDeleting ? (
              <>
                <RefreshCw className="mr-2 size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="mr-2 size-4" />
                Delete Subject
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// --------------------------------------------------
// Main Component
// --------------------------------------------------

export default function SubjectList() {
  const {
    data: subjects = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useGetAllSubjects();

  const deleteSubjectMutation = useDeleteSubject();
  const isDeleting = deleteSubjectMutation.isPending;

  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<SubjectItem | null>(
    null,
  );
  const [subjectToDelete, setSubjectToDelete] = useState<SubjectItem | null>(
    null,
  );

  const filteredSubjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return subjects;

    return subjects.filter((subject) =>
      [subject.name].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [subjects, search]);

  function handleRefresh() {
    void refetch();
  }

  async function handleDeleteSubject() {
    if (!subjectToDelete || isDeleting) return;

    try {
      await deleteSubjectMutation.mutateAsync(subjectToDelete.id);
      setSubjectToDelete(null);
    } catch {
      // Mutation hook already handles error toast.
    }
  }

  return (
    <>
      <Card className="rounded-card border-border/70 bg-card shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-xl font-semibold">
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10">
                <BookOpen className="size-5 text-primary" />
              </div>
              Subjects
            </CardTitle>

            <CardDescription>
              Manage academic subjects used across teachers and batches.
            </CardDescription>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search subjects..."
              className="h-10 rounded-input bg-background pl-9"
              aria-label="Search subjects"
            />
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <SubjectListSkeleton />
          ) : isError ? (
            <SubjectErrorState
              message={
                error.message || "Something went wrong while fetching subjects."
              }
              onRetry={handleRefresh}
              isFetching={isFetching}
            />
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="rounded-full px-3 py-1">
                    {filteredSubjects.length}
                  </Badge>

                  <span className="text-sm text-muted-foreground">
                    {filteredSubjects.length === 1
                      ? "Subject found"
                      : "Subjects found"}
                  </span>

                  {isFetching && (
                    <span
                      className="text-xs text-muted-foreground"
                      aria-live="polite"
                    >
                      Updating...
                    </span>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={isFetching}
                  onClick={handleRefresh}
                  className="w-fit rounded-button"
                >
                  <RefreshCw
                    className={`mr-2 size-4 ${
                      isFetching ? "animate-spin" : ""
                    }`}
                  />
                  Refresh
                </Button>
              </div>

              {filteredSubjects.length === 0 ? (
                <SubjectEmptyState isSearching={Boolean(search.trim())} />
              ) : (
                <div className="relative max-h-[500px] w-full max-w-full overflow-auto rounded-section border border-border">
                  <Table className="w-full min-w-[650px]">
                    <TableHeader className="sticky top-0 z-10 bg-muted shadow-sm">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="min-w-52 font-semibold">
                          Subject
                        </TableHead>
                        <TableHead className="min-w-36 font-semibold">
                          Created
                        </TableHead>
                        <TableHead className="w-16 text-right font-semibold">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {filteredSubjects.map((subject) => {
                        const createdAt = getSubjectCreatedAt(subject);

                        return (
                          <TableRow
                            key={subject.id}
                            className="transition-colors hover:bg-accent/40"
                          >
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3">
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                  <BookOpen className="size-4" />
                                </div>
                                <span>{subject.name || "—"}</span>
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Calendar className="size-3.5 shrink-0" />
                                <span>{createdAt ?? "—"}</span>
                              </div>
                            </TableCell>

                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="size-8"
                                      aria-label={`Actions for ${subject.name}`}
                                    >
                                      <MoreHorizontal className="size-4" />
                                    </Button>
                                  }
                                />

                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => setSelectedSubject(subject)}
                                  >
                                    <Pencil className="mr-2 size-4" />
                                    Edit
                                  </DropdownMenuItem>

                                  <DropdownMenuItem
                                    onClick={() => setSubjectToDelete(subject)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="mr-2 size-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Edit Subject Dialog */}
      {selectedSubject && (
        <SubjectForm
          key={selectedSubject.id}
          open={Boolean(selectedSubject)}
          hideTrigger
          initialData={{
            id: selectedSubject.id,
            name: selectedSubject.name ?? "",
          }}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedSubject(null);
            }
          }}
          onSuccessCallback={() => setSelectedSubject(null)}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <DeleteSubjectDialog
        subject={subjectToDelete}
        isDeleting={isDeleting}
        onClose={() => setSubjectToDelete(null)}
        onConfirm={handleDeleteSubject}
      />
    </>
  );
}