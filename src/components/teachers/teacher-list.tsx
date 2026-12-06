"use client";

import { useMemo, useState } from "react";
import {
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Users,
  RefreshCw,
  Mail,
  Phone,
  BookOpen,
  BriefcaseBusiness,
  GraduationCap,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

import {
  useGetAllTeachers,
  useDeleteTeacher,
  type TeachersListData,
} from "@/hooks/academic/use-teachers";
import { useGetAllSubjects } from "@/hooks/academic/use-subject";

import TeacherForm from "./teacher-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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

type TeacherItem = TeachersListData[number];
type TeacherSubjectItem = { id: string; name: string };

function getTeacherInitials(name?: string | null): string {
  if (!name?.trim()) return "T";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function getTeacherProfile(teacher: TeacherItem): string | undefined {
  if ("image" in teacher && teacher.image) return String(teacher.image);
  if ("teacherProfile" in teacher && teacher.teacherProfile) {
    return String(teacher.teacherProfile);
  }
  if ("profile" in teacher && teacher.profile) {
    return String(teacher.profile);
  }
  return undefined;
}

function getTeacherPhone(teacher: TeacherItem): string {
  if ("phoneNumber" in teacher && teacher.phoneNumber) {
    return String(teacher.phoneNumber);
  }
  if ("phone" in teacher && teacher.phone) {
    return String(teacher.phone);
  }
  return "";
}

function getTeacherAvatarFileId(teacher: TeacherItem): string | null {
  if ("avatarFileId" in teacher && teacher.avatarFileId) {
    return String(teacher.avatarFileId);
  }
  return null;
}

function getTeacherBio(teacher: TeacherItem): string {
  if ("bio" in teacher && teacher.bio) {
    return String(teacher.bio);
  }
  return "";
}

function parseLegacySubjectStrings(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof value !== "string") return [];

  const trimmed = value.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return trimmed
      .slice(1, -1)
      .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
      .map((item) => item.trim().replace(/^"(.*)"$/, "$1"))
      .filter(Boolean);
  }

  return [trimmed];
}

function resolveTeacherSubjects(
  teacher: TeacherItem,
  subjectsById: Map<string, TeacherSubjectItem>,
  subjectsByName: Map<string, TeacherSubjectItem>,
): TeacherSubjectItem[] {
  const record = teacher as Record<string, unknown>;
  const resolved: TeacherSubjectItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: TeacherSubjectItem) => {
    const key = `${item.id}:${item.name.toLowerCase()}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      resolved.push(item);
    }
  };

  // 1. teacher.subjects -> { id, name }[] or { subject: { id, name } }[] or string[]
  if (Array.isArray(record.subjects)) {
    for (const entry of record.subjects) {
      if (typeof entry === "string") {
        const trimmed = entry.trim();
        if (!trimmed) continue;

        const match =
          subjectsById.get(trimmed) ??
          subjectsByName.get(trimmed.toLowerCase());
        pushUnique(match ?? { id: trimmed, name: trimmed });
      } else if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;

        if (typeof obj.id === "string" && typeof obj.name === "string") {
          pushUnique({ id: obj.id, name: obj.name });
        } else if (obj.subject && typeof obj.subject === "object") {
          const nested = obj.subject as Record<string, unknown>;
          if (
            typeof nested.id === "string" &&
            typeof nested.name === "string"
          ) {
            pushUnique({ id: nested.id, name: nested.name });
          }
        } else if (typeof obj.subjectId === "string") {
          const match = subjectsById.get(obj.subjectId);
          if (match) pushUnique(match);
        }
      }
    }
  }

  // 2. teacher.teacherSubjects -> Drizzle relation [{ subjectId, subject: { id, name } }]
  if (Array.isArray(record.teacherSubjects)) {
    for (const entry of record.teacherSubjects) {
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;

      if (obj.subject && typeof obj.subject === "object") {
        const nested = obj.subject as Record<string, unknown>;
        if (typeof nested.id === "string" && typeof nested.name === "string") {
          pushUnique({ id: nested.id, name: nested.name });
          continue;
        }
      }

      if (typeof obj.subjectId === "string") {
        const match = subjectsById.get(obj.subjectId);
        if (match) pushUnique(match);
      }
    }
  }

  // 3. teacher.subjectIds -> string[] resolved from useGetAllSubjects()
  if (Array.isArray(record.subjectIds)) {
    for (const id of record.subjectIds) {
      if (typeof id !== "string") continue;
      const match = subjectsById.get(id.trim());
      if (match) pushUnique(match);
    }
  }

  // 4. Legacy teacher.subject -> string | string[]
  if (record.subject) {
    for (const raw of parseLegacySubjectStrings(record.subject)) {
      const match =
        subjectsById.get(raw) ?? subjectsByName.get(raw.toLowerCase());
      pushUnique(match ?? { id: raw, name: raw });
    }
  }

  return resolved;
}

// --------------------------------------------------
// Subcomponents
// --------------------------------------------------

function TeacherListSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading teachers" aria-busy="true">
      {Array.from({ length: 5 }).map((_, index) => (
        <Skeleton key={index} className="h-14 w-full rounded-md" />
      ))}
    </div>
  );
}

function TeacherEmptyState({ isSearching }: { isSearching: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted">
        <Users className="size-7 text-muted-foreground" />
      </div>

      <div className="space-y-1">
        <h3 className="font-semibold text-foreground">
          {isSearching ? "No matching teachers" : "No teachers yet"}
        </h3>

        <p className="max-w-sm text-sm text-muted-foreground">
          {isSearching
            ? "Try searching with a different name, email, phone or subject."
            : "Teacher profiles will appear here when they are available."}
        </p>
      </div>
    </div>
  );
}

function TeacherErrorState({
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
          Failed to load teachers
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

function DeleteTeacherDialog({
  teacher,
  isDeleting,
  onClose,
  onConfirm,
}: {
  teacher: TeacherItem | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open={Boolean(teacher)}
      onOpenChange={(open) => {
        if (!open && !isDeleting) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="size-5 text-destructive" />
          </div>

          <AlertDialogTitle>Delete Teacher?</AlertDialogTitle>

          <AlertDialogDescription>
            Are you sure you want to delete{" "}
            <span className="font-semibold text-foreground">
              {teacher?.name}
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
                Delete Teacher
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function TeacherAvatar({ teacher }: { teacher: TeacherItem }) {
  const profileUrl = getTeacherProfile(teacher);

  return (
    <Avatar className="size-9 shrink-0 border border-border">
      {profileUrl && (
        <AvatarImage
          src={profileUrl}
          alt={teacher.name || "Teacher"}
          className="object-cover"
        />
      )}

      <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
        {getTeacherInitials(teacher.name)}
      </AvatarFallback>
    </Avatar>
  );
}

// --------------------------------------------------
// Main Component
// --------------------------------------------------

export default function TeacherList() {
  const {
    data: teachers = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useGetAllTeachers();

  const { data: allSubjects = [] } = useGetAllSubjects();

  const deleteTeacherMutation = useDeleteTeacher();
  const isDeleting = deleteTeacherMutation.isPending;

  const [search, setSearch] = useState("");
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherItem | null>(
    null,
  );
  const [teacherToDelete, setTeacherToDelete] = useState<TeacherItem | null>(
    null,
  );

  // Lookup maps for resolving subjectIds or names from useGetAllSubjects()
  const { subjectsById, subjectsByName } = useMemo(() => {
    const byId = new Map<string, TeacherSubjectItem>();
    const byName = new Map<string, TeacherSubjectItem>();

    for (const sub of allSubjects) {
      const item = { id: sub.id, name: sub.name };
      byId.set(sub.id, item);
      byName.set(sub.name.trim().toLowerCase(), item);
    }

    return { subjectsById: byId, subjectsByName: byName };
  }, [allSubjects]);

  const filteredTeachers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return teachers;

    return teachers.filter((teacher) =>
      [
        teacher.name,
        teacher.email,
        getTeacherPhone(teacher),
        resolveTeacherSubjects(teacher, subjectsById, subjectsByName)
          .map((sub) => sub.name)
          .join(" "),
        teacher.experienceYears,
        teacher.qualification,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [teachers, search, subjectsById, subjectsByName]);

  function handleRefresh() {
    void refetch();
  }

  async function handleDeleteTeacher() {
    if (!teacherToDelete || isDeleting) return;

    try {
      await deleteTeacherMutation.mutateAsync(teacherToDelete.id);
      toast.success("Teacher deleted successfully.");
      setTeacherToDelete(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Unable to delete teacher. Please try again.",
      );
    }
  }

  const selectedTeacherSubjectIds = useMemo(() => {
    if (!selectedTeacher) return [];

    return resolveTeacherSubjects(
      selectedTeacher,
      subjectsById,
      subjectsByName,
    ).flatMap((sub) => {
      const match =
        subjectsById.get(sub.id) ??
        subjectsByName.get(sub.name.trim().toLowerCase());
      return match ? [match.id] : [];
    });
  }, [selectedTeacher, subjectsById, subjectsByName]);

  return (
    <>
      <Card className="rounded-card border-border/70 bg-card shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-xl font-semibold">
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10">
                <Users className="size-5 text-primary" />
              </div>
              Teachers
            </CardTitle>

            <CardDescription>
              Manage teacher profiles, qualifications, experience and subjects.
            </CardDescription>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search teachers..."
              className="h-10 rounded-input bg-background pl-9"
              aria-label="Search teachers"
            />
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <TeacherListSkeleton />
          ) : isError ? (
            <TeacherErrorState
              message={
                error.message || "Something went wrong while fetching teachers."
              }
              onRetry={handleRefresh}
              isFetching={isFetching}
            />
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="rounded-full px-3 py-1">
                    {filteredTeachers.length}
                  </Badge>

                  <span className="text-sm text-muted-foreground">
                    {filteredTeachers.length === 1
                      ? "Teacher found"
                      : "Teachers found"}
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

              {filteredTeachers.length === 0 ? (
                <TeacherEmptyState isSearching={Boolean(search.trim())} />
              ) : (
                <div className="relative max-h-[500px] w-full max-w-full overflow-auto rounded-section border border-border">
                  <Table className="w-full min-w-[1000px]">
                    <TableHeader className="sticky top-0 z-10 bg-muted shadow-sm">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="min-w-44 font-semibold">
                          Teacher
                        </TableHead>
                        <TableHead className="min-w-52 font-semibold">
                          Email
                        </TableHead>
                        <TableHead className="min-w-36 font-semibold">
                          Phone
                        </TableHead>
                        <TableHead className="min-w-44 font-semibold">
                          Subjects
                        </TableHead>
                        <TableHead className="min-w-32 font-semibold">
                          Experience
                        </TableHead>
                        <TableHead className="min-w-40 font-semibold">
                          Qualification
                        </TableHead>
                        <TableHead className="w-16 text-right font-semibold">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {filteredTeachers.map((teacher) => {
                        const phone = getTeacherPhone(teacher);
                        const subjects = resolveTeacherSubjects(
                          teacher,
                          subjectsById,
                          subjectsByName,
                        );

                        return (
                          <TableRow
                            key={teacher.id}
                            className="transition-colors hover:bg-accent/40"
                          >
                            <TableCell className="whitespace-nowrap font-medium">
                              <div className="flex items-center gap-3">
                                <TeacherAvatar teacher={teacher} />
                                <span>{teacher.name || "—"}</span>
                              </div>
                            </TableCell>

                            <TableCell>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Mail className="size-3.5 shrink-0" />
                                <span className="truncate">
                                  {teacher.email || "—"}
                                </span>
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Phone className="size-3.5 shrink-0" />
                                {phone || "—"}
                              </div>
                            </TableCell>

                            <TableCell>
                              {subjects.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {subjects.map((sub) => (
                                    <Badge
                                      key={`${sub.id}-${sub.name}`}
                                      variant="secondary"
                                      className="text-xs font-normal"
                                    >
                                      {sub.name}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                  <BookOpen className="size-3.5 shrink-0" />
                                  <span>—</span>
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <div className="flex items-center gap-2 text-sm">
                                <BriefcaseBusiness className="size-4 text-muted-foreground" />
                                {teacher.experienceYears ?? 0} Years
                              </div>
                            </TableCell>

                            <TableCell>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <GraduationCap className="size-4 shrink-0" />
                                {teacher.qualification || "—"}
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
                                      aria-label={`Actions for ${teacher.name}`}
                                    >
                                      <MoreHorizontal className="size-4" />
                                    </Button>
                                  }
                                />

                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => setSelectedTeacher(teacher)}
                                  >
                                    <Pencil className="mr-2 size-4" />
                                    Edit
                                  </DropdownMenuItem>

                                  <DropdownMenuItem
                                    onClick={() => setTeacherToDelete(teacher)}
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

      {/* Edit Teacher Dialog */}
      {selectedTeacher && (
        <TeacherForm
          key={selectedTeacher.id}
          open={Boolean(selectedTeacher)}
          hideTrigger
          initialData={{
            id: selectedTeacher.id,
            name: selectedTeacher.name ?? "",
            email: selectedTeacher.email ?? "",
            phoneNumber: getTeacherPhone(selectedTeacher),
            image: getTeacherProfile(selectedTeacher) ?? null,
            avatarFileId: getTeacherAvatarFileId(selectedTeacher),
            bio: getTeacherBio(selectedTeacher),
            subjectIds: selectedTeacherSubjectIds,
            newSubjects: [],
            experienceYears: selectedTeacher.experienceYears ?? 1,
            qualification: selectedTeacher.qualification ?? "",
          }}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedTeacher(null);
            }
          }}
          onSuccessCallback={() => setSelectedTeacher(null)}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <DeleteTeacherDialog
        teacher={teacherToDelete}
        isDeleting={isDeleting}
        onClose={() => setTeacherToDelete(null)}
        onConfirm={handleDeleteTeacher}
      />
    </>
  );
}