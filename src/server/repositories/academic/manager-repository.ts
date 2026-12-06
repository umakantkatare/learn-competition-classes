import { db } from "@/db";
import { managerProfiles } from "@/db/schema/academic-schema";
import { user } from "@/db/schema/auth-schema";
import { asc, eq } from "drizzle-orm";

export type ManagerProfile = typeof managerProfiles.$inferSelect;
export type NewManagerProfile = typeof managerProfiles.$inferInsert;
export type UpdateManagerProfile = Partial<
  Pick<NewManagerProfile, "employeeCode">
>;

export type UpdateManagerUser = Partial<
  Pick<
    typeof user.$inferInsert,
    "name" | "email" | "phoneNumber" | "image" | "avatarFileId"
  >
>;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

export type ManagerListItem = {
  managerProfileId: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  image: string | null;
  avatarFileId: string | null;
  employeeCode: string;
};

export type ManagerProfileWithUser = {
  id: string;
  userId: string;
  employeeCode: string;
  createdAt: Date;
  updatedAt: Date;
};

export type UpdateOwnManagerProfile = Partial<
  Pick<
    typeof user.$inferInsert,
    "name" | "phoneNumber" | "image" | "avatarFileId"
  >
>;

export type UpdatedManagerUser = Pick<
  typeof user.$inferSelect,
  "id" | "name" | "email" | "phoneNumber" | "image" | "avatarFileId"
>;

export class ManagerRepository {
  async create(
    data: NewManagerProfile,
    executor: DbExecutor = db,
  ): Promise<ManagerProfile> {
    const [result] = await executor
      .insert(managerProfiles)
      .values(data)
      .returning();

    return result;
  }

  // Single innerJoin query (zero N+1) + deterministic sorting
  async findAll(executor: DbExecutor = db): Promise<ManagerListItem[]> {
    return executor
      .select({
        managerProfileId: managerProfiles.id,
        userId: managerProfiles.userId,
        name: user.name,
        email: user.email,
        phone: user.phoneNumber,
        image: user.image,
        avatarFileId: user.avatarFileId,
        employeeCode: managerProfiles.employeeCode,
      })
      .from(managerProfiles)
      .innerJoin(user, eq(managerProfiles.userId, user.id))
      .orderBy(asc(user.name));
  }

  async findById(
    id: string,
    executor: DbExecutor = db,
  ): Promise<ManagerProfile | undefined> {
    const [result] = await executor
      .select()
      .from(managerProfiles)
      .where(eq(managerProfiles.id, id))
      .limit(1);

    return result;
  }

  async findByUserId(
    userId: string,
    executor: DbExecutor = db,
  ): Promise<ManagerProfile | undefined> {
    const [result] = await executor
      .select()
      .from(managerProfiles)
      .where(eq(managerProfiles.userId, userId))
      .limit(1);

    return result;
  }

  async findByEmail(
    email: string,
    executor: DbExecutor = db,
  ): Promise<ManagerProfileWithUser | undefined> {
    const normalizedEmail = email.trim().toLowerCase();

    const [result] = await executor
      .select({
        id: managerProfiles.id,
        userId: managerProfiles.userId,
        employeeCode: managerProfiles.employeeCode,
        createdAt: managerProfiles.createdAt,
        updatedAt: managerProfiles.updatedAt,
      })
      .from(managerProfiles)
      .innerJoin(user, eq(managerProfiles.userId, user.id))
      .where(eq(user.email, normalizedEmail))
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
    data: UpdateManagerProfile,
    executor: DbExecutor = db,
  ): Promise<ManagerProfile | undefined> {
    const [result] = await executor
      .update(managerProfiles)
      .set(data)
      .where(eq(managerProfiles.id, id))
      .returning();

    return result;
  }

  async updateManagerUser(
    userId: string,
    data: UpdateManagerUser,
    executor: DbExecutor = db,
  ): Promise<UpdatedManagerUser | undefined> {
    const [result] = await executor
      .update(user)
      .set(data)
      .where(eq(user.id, userId))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        image: user.image,
        avatarFileId: user.avatarFileId,
      });

    return result;
  }

  async updateUserProfile(
    userId: string,
    data: UpdateOwnManagerProfile,
    executor: DbExecutor = db,
  ): Promise<UpdatedManagerUser | undefined> {
    const [result] = await executor
      .update(user)
      .set(data)
      .where(eq(user.id, userId))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        image: user.image,
        avatarFileId: user.avatarFileId,
      });

    return result;
  }

  async delete(
    id: string,
    executor: DbExecutor = db,
  ): Promise<ManagerProfile | undefined> {
    const [result] = await executor
      .delete(managerProfiles)
      .where(eq(managerProfiles.id, id))
      .returning();

    return result;
  }
}

export const managerRepository = new ManagerRepository();