import { randomInt } from "node:crypto";
import { db } from "@/db";
import { TeacherRepository } from "@/server/repositories/academic/teacher-repository";
import type { DbExecutor } from "@/server/repositories/academic/teacher-repository";
import { SubjectRepository } from "@/server/repositories/academic/subject-repository";
import { AppError, getPgError } from "@/helper/errors/app-error";
import {
  createTeacherSchema,
  updateTeacherSchema,
} from "@/validations/academic/teacher-validations";

type CreateTeacherDependencies = {
  createAuthUser: (input: {
    name: string;
    email: string;
    password: string;
    phoneNumber: string;
    image?: string | null;
    avatarFileId?: string | null;
  }) => Promise<{ id: string }>;
  // Compensating rollback agar profile creation fail ho jaye
  deleteAuthUser?: (userId: string) => Promise<void>;
};

export class TeacherService {
  constructor(
    private readonly teacherRepo = new TeacherRepository(),
    private readonly subjectRepo = new SubjectRepository(),
  ) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      if (pgError.constraint === "subject_name_unique") {
        throw new AppError(
          "A subject with this name already exists.",
          409,
          "DUPLICATE_SUBJECT",
          "newSubjects",
        );
      }

      throw new AppError(
        "A teacher profile already exists for this user.",
        409,
        "DUPLICATE_TEACHER_PROFILE",
      );
    }

    if (pgError?.code === "23503") {
      throw new AppError(
        "Cannot delete this teacher because they have assigned lectures.",
        409,
        "TEACHER_IN_USE",
      );
    }

    throw error;
  }

  private async resolveSubjectIds(
    subjectIds: string[],
    newSubjects: string[],
    executor: DbExecutor,
  ): Promise<string[]> {
    const subjects = await this.subjectRepo.findAll(executor);
    const subjectsById = new Map(subjects.map((subject) => [subject.id, subject]));
    const subjectsByName = new Map(
      subjects.map((subject) => [subject.name.toLowerCase(), subject]),
    );

    if (subjectIds.some((id) => !subjectsById.has(id))) {
      throw new AppError(
        "One or more selected subjects no longer exist.",
        400,
        "INVALID_SUBJECT",
        "subjectIds",
      );
    }

    const resolvedIds = new Set(subjectIds);

    for (const rawName of newSubjects) {
      const name = rawName.trim();
      const normalizedName = name.toLowerCase();
      const existingSubject = subjectsByName.get(normalizedName);

      if (existingSubject) {
        resolvedIds.add(existingSubject.id);
        continue;
      }

      const createdSubject = await this.subjectRepo.create({ name }, executor);
      subjectsByName.set(normalizedName, createdSubject);
      resolvedIds.add(createdSubject.id);
    }

    return Array.from(resolvedIds);
  }

  async createProfile(input: unknown, dependencies: CreateTeacherDependencies) {
    const data = createTeacherSchema.parse(input);
    const email = data.email.trim().toLowerCase();

    const existingUser = await this.teacherRepo.findUserByEmail(email);

    if (existingUser) {
      throw new AppError(
        "A user with this email already exists.",
        409,
        "DUPLICATE_EMAIL",
        "email",
      );
    }

    const temporaryPassword = this.generateTemporaryPassword();

    const authUser = await dependencies.createAuthUser({
      name: data.name,
      email,
      password: temporaryPassword,
      phoneNumber: data.phoneNumber,
      image: data.image ?? null,
      avatarFileId: data.avatarFileId ?? null,
    });

    try {
      const teacher = await db.transaction(async (tx) => {
        const createdTeacher = await this.teacherRepo.create(
          {
            userId: authUser.id,
            experienceYears: data.experienceYears,
            qualification: data.qualification,
            bio: data.bio,
          },
          tx,
        );

        if (!createdTeacher) {
          throw new AppError(
            "Failed to create teacher profile.",
            500,
            "CREATE_FAILED",
          );
        }

        const subjectIds = await this.resolveSubjectIds(
          data.subjectIds,
          data.newSubjects,
          tx,
        );
        await this.teacherRepo.replaceSubjects(createdTeacher.id, subjectIds, tx);

        return createdTeacher;
      });

      if (!teacher) {
        throw new AppError(
          "Failed to create teacher profile.",
          500,
          "CREATE_FAILED",
        );
      }

      return {
        ...teacher,
        userId: authUser.id,
        name: data.name,
        email,
        phone: data.phoneNumber,
        image: data.image ?? null,
        avatarFileId: data.avatarFileId ?? null,
        temporaryPassword,
      };
    } catch (error) {
      // Orphan auth user cleanup
      if (dependencies.deleteAuthUser) {
        await dependencies.deleteAuthUser(authUser.id).catch(() => {});
      }

      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async getAllTeachers() {
    return this.teacherRepo.findAll();
  }

  async getProfileById(id: string) {
    const teacher = await this.teacherRepo.findById(id);

    if (!teacher) {
      throw new AppError("Teacher profile not found.", 404, "NOT_FOUND");
    }

    return teacher;
  }

  async getProfileByIdWithUser(id: string) {
    const teacher = await this.teacherRepo.findByIdWithUser(id);

    if (!teacher) {
      throw new AppError("Teacher profile not found.", 404, "NOT_FOUND");
    }

    return teacher;
  }

  async getProfileByUserId(userId: string) {
    const teacher = await this.teacherRepo.findByUserId(userId);

    if (!teacher) {
      throw new AppError("Teacher profile not found.", 404, "NOT_FOUND");
    }

    return teacher;
  }

  async updateProfile(id: string, input: unknown) {
    const data = updateTeacherSchema.parse(input);

    const updateData = {
      ...(data.experienceYears !== undefined && {
        experienceYears: data.experienceYears,
      }),
      ...(data.qualification !== undefined && {
        qualification: data.qualification,
      }),
      ...(data.bio !== undefined && { bio: data.bio }),
    };

    const shouldUpdateSubjects =
      data.subjectIds !== undefined || data.newSubjects !== undefined;

    if (Object.keys(updateData).length === 0 && !shouldUpdateSubjects) {
      throw new AppError(
        "No valid fields provided for update.",
        400,
        "EMPTY_UPDATE",
      );
    }

    try {
      return await db.transaction(async (tx) => {
        const updated =
          Object.keys(updateData).length > 0
            ? await this.teacherRepo.update(id, updateData, tx)
            : await this.teacherRepo.findById(id, tx);

        if (!updated) {
          throw new AppError("Teacher profile not found.", 404, "NOT_FOUND");
        }

        if (shouldUpdateSubjects) {
          const subjectIds = await this.resolveSubjectIds(
            data.subjectIds ?? [],
            data.newSubjects ?? [],
            tx,
          );
          await this.teacherRepo.replaceSubjects(id, subjectIds, tx);
        }

        return updated;
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  async deleteProfile(id: string) {
    try {
      const deleted = await this.teacherRepo.delete(id);

      if (!deleted) {
        throw new AppError("Teacher profile not found.", 404, "NOT_FOUND");
      }

      return {
        id: deleted.id,
        message: "Teacher profile deleted successfully.",
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  private generateTemporaryPassword(length = 12): string {
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$!";

    return Array.from(
      { length },
      () => chars[randomInt(0, chars.length)],
    ).join("");
  }
}

export const teacherService = new TeacherService();