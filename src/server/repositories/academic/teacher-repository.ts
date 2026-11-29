import { db } from "@/db";
import { teacherProfiles } from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";

import { eq, inArray } from "drizzle-orm";

import type {
  CreateTeacherPayload,
  UpdateTeacherPayload,
} from "@/validations/academic/teacher-validations";

// --------------------------------------------------------------------------
// TYPES
// --------------------------------------------------------------------------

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

  subject: TeacherProfile["subject"];
  experienceYears: TeacherProfile["experienceYears"];
  qualification: TeacherProfile["qualification"];
  bio: TeacherProfile["bio"];
};

export type CreateTeacherProfileData = Pick<
  CreateTeacherPayload,
  "subject" | "experienceYears" | "qualification" | "bio"
> & {
  userId: string;
};

export type UpdateTeacherProfileData = Pick<
  UpdateTeacherPayload,
  "subject" | "experienceYears" | "qualification" | "bio"
>;

// --------------------------------------------------------------------------
// TEACHER REPOSITORY
// --------------------------------------------------------------------------

export class TeacherRepository {
  // ------------------------------------------------------------------------
  // CREATE TEACHER PROFILE
  // ------------------------------------------------------------------------

  async create(
    data: CreateTeacherProfileData,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile> {
    const [result] = await executor
      .insert(teacherProfiles)
      .values(data)
      .returning();

    if (!result) {
      throw new Error("Failed to create teacher profile.");
    }

    return result;
  }

  // ------------------------------------------------------------------------
  // GET ALL TEACHERS WITH USER DETAILS
  // ------------------------------------------------------------------------

  async findAll(executor: DbExecutor = db): Promise<TeacherWithUser[]> {
    return executor
      .select({
        id: teacherProfiles.id,
        userId: teacherProfiles.userId,

        name: user.name,
        email: user.email,
        phone: user.phoneNumber,

        image: user.image,
        avatarFileId: user.avatarFileId,

        subject: teacherProfiles.subject,
        experienceYears: teacherProfiles.experienceYears,
        qualification: teacherProfiles.qualification,
        bio: teacherProfiles.bio,
      })
      .from(teacherProfiles)
      .innerJoin(user, eq(teacherProfiles.userId, user.id));
  }

  // ------------------------------------------------------------------------
  // FIND TEACHER BY PROFILE ID
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // FIND MULTIPLE TEACHERS BY IDS (BULK)
  // ------------------------------------------------------------------------

  async findManyByIds(
    ids: string[],
    executor: DbExecutor = db,
  ): Promise<TeacherProfile[]> {
    if (ids.length === 0) {
      return [];
    }

    const uniqueIds = [...new Set(ids)];

    return executor
      .select()
      .from(teacherProfiles)
      .where(inArray(teacherProfiles.id, uniqueIds));
  }

  // ------------------------------------------------------------------------
  // FIND TEACHER BY USER ID
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // CHECK USER EMAIL
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // UPDATE TEACHER PROFILE
  // ------------------------------------------------------------------------

  async update(
    id: string,
    data: UpdateTeacherProfileData,
    executor: DbExecutor = db,
  ): Promise<TeacherProfile | undefined> {
    if (Object.keys(data).length === 0) {
      throw new Error(
        "At least one field is required to update a teacher profile.",
      );
    }

    const [result] = await executor
      .update(teacherProfiles)
      .set(data)
      .where(eq(teacherProfiles.id, id))
      .returning();

    return result;
  }

  // ------------------------------------------------------------------------
  // DELETE TEACHER PROFILE
  // ------------------------------------------------------------------------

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

  // ------------------------------------------------------------------------
  // FIND TEACHER BY ID WITH USER DETAILS
  // ------------------------------------------------------------------------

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

    if (!result) {
      return undefined;
    }

    return {
      ...result.teacher,
      user: result.user,
    };
  }
}

// --------------------------------------------------------------------------
// REPOSITORY INSTANCE
// --------------------------------------------------------------------------

export const teacherRepository = new TeacherRepository();
