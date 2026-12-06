import { db } from "@/db";
import {
  subject,
  teacherProfiles,
  teacherSubjects,
} from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";
import { asc, eq, inArray, sql } from "drizzle-orm";
import type {
  CreateTeacherPayload,
  UpdateTeacherPayload,
} from "@/validations/academic/teacher-validations";

export type TeacherProfile = typeof teacherProfiles.$inferSelect;
export type NewTeacherProfile = typeof teacherProfiles.$inferInsert;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export type TeacherWithUser = {
  id: TeacherProfile["id"];
  userId: TeacherProfile["userId"];
  name: typeof user.$inferSelect.name;
  email: typeof user.$inferSelect.email;
  phone: typeof user.$inferSelect.phoneNumber;
  image: typeof user.$inferSelect.image;
  avatarFileId: typeof user.$inferSelect.avatarFileId;
  experienceYears: TeacherProfile["experienceYears"];
  qualification: TeacherProfile["qualification"];
  bio: TeacherProfile["bio"];
};

export type TeacherWithSubjects = TeacherWithUser & {
  subjects: Array<{ id: string; name: string }>;
};

export type CreateTeacherProfileData = Pick<
  CreateTeacherPayload,
  "experienceYears" | "qualification" | "bio"
> & {
  userId: string;
};

export type UpdateTeacherProfileData = Partial<
  Pick<UpdateTeacherPayload, "experienceYears" | "qualification" | "bio">
>;

function getLegacySubjectNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((name): name is string => typeof name === "string")
    .map((name) => name.trim())
    .filter(Boolean);
}

export class TeacherRepository {
  async create(
    data: CreateTeacherProfileData,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile> {
    const [result] = await executor
      .insert(teacherProfiles)
      .values(data)
      .returning();

    return result;
  }

  async findAll(executor: DbExecutor = db): Promise<TeacherWithSubjects[]> {
    const rows = await executor
      .select({
        id: teacherProfiles.id,
        userId: teacherProfiles.userId,
        name: user.name,
        email: user.email,
        phone: user.phoneNumber,
        image: user.image,
        avatarFileId: user.avatarFileId,
        experienceYears: teacherProfiles.experienceYears,
        qualification: teacherProfiles.qualification,
        bio: teacherProfiles.bio,
        subjectId: subject.id,
        subjectName: subject.name,
        legacySubjects: sql<unknown>`to_jsonb(${teacherProfiles})->'subject'`,
      })
      .from(teacherProfiles)
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .leftJoin(
        teacherSubjects,
        eq(teacherProfiles.id, teacherSubjects.teacherId),
      )
      .leftJoin(subject, eq(teacherSubjects.subjectId, subject.id))
      .orderBy(asc(user.name), asc(subject.name));

    const teachers = new Map<string, TeacherWithSubjects>();
    const legacySubjectsByTeacher = new Map<string, string[]>();

    for (const row of rows) {
      let teacher = teachers.get(row.id);

      if (!teacher) {
        teacher = {
          id: row.id,
          userId: row.userId,
          name: row.name,
          email: row.email,
          phone: row.phone,
          image: row.image,
          avatarFileId: row.avatarFileId,
          experienceYears: row.experienceYears,
          qualification: row.qualification,
          bio: row.bio,
          subjects: [],
        };
        teachers.set(row.id, teacher);
      }

      const legacyNames = getLegacySubjectNames(row.legacySubjects);
      if (legacyNames.length > 0) {
        const names = legacySubjectsByTeacher.get(row.id) ?? [];
        names.push(...legacyNames);
        legacySubjectsByTeacher.set(row.id, names);
      }

      if (row.subjectId && row.subjectName) {
        teacher.subjects.push({
          id: row.subjectId,
          name: row.subjectName,
        });
      }
    }

    for (const [teacherId, legacyNames] of legacySubjectsByTeacher) {
      const teacher = teachers.get(teacherId);
      if (!teacher) continue;

      const seenNames = new Set(
        teacher.subjects.map((item) => item.name.trim().toLowerCase()),
      );

      for (const name of legacyNames) {
        const normalizedName = name.toLowerCase();
        if (seenNames.has(normalizedName)) continue;

        seenNames.add(normalizedName);
        teacher.subjects.push({
          id: `legacy:${normalizedName}`,
          name,
        });
      }
    }

    return Array.from(teachers.values());
  }

  async replaceSubjects(
    teacherId: string,
    subjectIds: string[],
    executor: DbExecutor = db,
  ): Promise<void> {
    await executor
      .delete(teacherSubjects)
      .where(eq(teacherSubjects.teacherId, teacherId));

    if (subjectIds.length === 0) return;

    await executor.insert(teacherSubjects).values(
      subjectIds.map((subjectId) => ({
        teacherId,
        subjectId,
      })),
    );
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile | undefined> {
    const [result] = await executor
      .select()
      .from(teacherProfiles)
      .where(eq(teacherProfiles.id, id))
      .limit(1);

    return result;
  }

  async findByIdWithUser(id: string, executor: DbExecutor = db) {
    const [result] = await executor
      .select({
        teacher: teacherProfiles,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phoneNumber,
          image: user.image,
          avatarFileId: user.avatarFileId,
        },
      })
      .from(teacherProfiles)
      .innerJoin(user, eq(teacherProfiles.userId, user.id))
      .where(eq(teacherProfiles.id, id))
      .limit(1);

    if (!result) return undefined;

    return {
      ...result.teacher,
      user: result.user,
    };
  }

  async findManyByIds(
    ids: string[],
    executor: DbExecutor = db,
  ): Promise<TeacherProfile[]> {
    if (ids.length === 0) return [];

    const uniqueIds = [...new Set(ids)];

    return executor
      .select()
      .from(teacherProfiles)
      .where(inArray(teacherProfiles.id, uniqueIds));
  }

  async findByUserId(
    userId: string,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile | undefined> {
    const [result] = await executor
      .select()
      .from(teacherProfiles)
      .where(eq(teacherProfiles.userId, userId))
      .limit(1);

    return result;
  }

  async findUserByEmail(
    email: string,
    executor: DbExecutor = db,
  ): Promise<{ id: string; email: string } | undefined> {
    const normalizedEmail = email.trim().toLowerCase();

    const [result] = await executor
      .select({
        id: user.id,
        email: user.email,
      })
      .from(user)
      .where(eq(user.email, normalizedEmail))
      .limit(1);

    return result;
  }

  async update(
    id: string,
    data: UpdateTeacherProfileData,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile | undefined> {
    const [result] = await executor
      .update(teacherProfiles)
      .set(data)
      .where(eq(teacherProfiles.id, id))
      .returning();

    return result;
  }

  async delete(
    id: string,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile | undefined> {
    const [result] = await executor
      .delete(teacherProfiles)
      .where(eq(teacherProfiles.id, id))
      .returning();

    return result;
  }
}

export const teacherRepository = new TeacherRepository();
