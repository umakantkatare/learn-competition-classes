import { randomBytes } from "node:crypto";
import {
  ManagerRepository,
  type UpdateManagerUser,
  type UpdateOwnManagerProfile,
} from "@/server/repositories/academic/manager-repository";
import { db } from "@/db";
import { AppError, getPgError } from "@/helper/errors/app-error";
import {
  createManagerSchema,
  updateManagerProfileSchema,
  updateOwnManagerProfileSchema,
  type CreateManagerInput,
  type UpdateOwnManagerProfileInput,
} from "@/validations/academic/manager-validations";

type CreatedAuthUser = {
  id: string;
  name: string;
  email: string;
};

type CreateManagerDependencies = {
  createAuthUser: (input: {
    name: string;
    email: string;
    password: string;
    phoneNumber: string;
    image?: string | null;
    avatarFileId?: string | null;
  }) => Promise<CreatedAuthUser>;
  // Compensating rollback agar profile insert fail ho jaye
  deleteAuthUser?: (userId: string) => Promise<void>;
};

type CreateManagerResult = {
  userId: string;
  managerProfileId: string;
  name: string;
  email: string;
  temporaryPassword: string;
};

export class ManagerService {
  constructor(private readonly managerRepo = new ManagerRepository()) {}

  private handleDbError(error: unknown): never {
    const pgError = getPgError(error);

    if (pgError?.code === "23505") {
      const constraint = pgError.constraint ?? "";
      const detail = pgError.detail ?? "";

      if (
        constraint.includes("employee_code") ||
        detail.includes("employee_code")
      ) {
        throw new AppError(
          "This employee code is already in use.",
          409,
          "DUPLICATE_EMPLOYEE_CODE",
          "employeeCode",
        );
      }

      if (constraint.includes("phone") || detail.includes("phone")) {
        throw new AppError(
          "This phone number is already in use.",
          409,
          "DUPLICATE_PHONE",
          "phoneNumber",
        );
      }

      if (constraint.includes("email") || detail.includes("email")) {
        throw new AppError(
          "An account with this email already exists.",
          409,
          "DUPLICATE_EMAIL",
          "email",
        );
      }

      if (constraint.includes("user_id") || detail.includes("user_id")) {
        throw new AppError(
          "A manager profile already exists for this user.",
          409,
          "DUPLICATE_MANAGER_PROFILE",
        );
      }

      throw new AppError("Duplicate record already exists.", 409, "CONFLICT");
    }

    if (pgError?.code === "23514") {
      throw new AppError(
        "Employee code cannot be blank.",
        400,
        "INVALID_EMPLOYEE_CODE",
        "employeeCode",
      );
    }

    throw error;
  }

  private generateTemporaryPassword(): string {
    return randomBytes(6).toString("base64url");
  }

  // ------------------------------------------------
  // Create Manager
  // ------------------------------------------------

  async createManager(
    input: CreateManagerInput,
    dependencies: CreateManagerDependencies,
  ): Promise<CreateManagerResult> {
    const data = createManagerSchema.parse(input);
    const email = data.email.trim().toLowerCase();

    const existingUser = await this.managerRepo.findUserByEmail(email);

    if (existingUser) {
      throw new AppError(
        "An account with this email already exists.",
        409,
        "DUPLICATE_EMAIL",
        "email",
      );
    }

    const temporaryPassword = this.generateTemporaryPassword();
    console.log(`Temporary password for ${email}: ${temporaryPassword}`);

    const createdUser = await dependencies.createAuthUser({
      name: data.name,
      email,
      password: temporaryPassword,
      phoneNumber: data.phoneNumber,
      image: data.image ?? null,
      avatarFileId: data.avatarFileId ?? null,
    });

    try {
      const profile = await this.managerRepo.create({
        userId: createdUser.id,
        employeeCode: data.employeeCode,
      });

      if (!profile) {
        throw new AppError(
          "Failed to create manager profile.",
          500,
          "CREATE_FAILED",
        );
      }

      return {
        userId: createdUser.id,
        managerProfileId: profile.id,
        name: createdUser.name,
        email: createdUser.email,
        temporaryPassword,
      };
    } catch (error) {
      // Orphan auth user cleanup
      if (dependencies.deleteAuthUser) {
        await dependencies.deleteAuthUser(createdUser.id).catch(() => {});
      }

      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // ------------------------------------------------
  // Reads
  // ------------------------------------------------

  async getAllManagers() {
    return this.managerRepo.findAll();
  }

  async getProfileById(id: string) {
    const profile = await this.managerRepo.findById(id);

    if (!profile) {
      throw new AppError("Manager profile not found.", 404, "NOT_FOUND");
    }

    return profile;
  }

  async getProfileByUserId(userId: string) {
    const profile = await this.managerRepo.findByUserId(userId);

    if (!profile) {
      throw new AppError(
        "Manager profile not found for this user.",
        404,
        "NOT_FOUND",
      );
    }

    return profile;
  }

  // ------------------------------------------------
  // Admin Update Manager Profile (1 DB query)
  // ------------------------------------------------

  async updateManagerProfile(id: string, data: unknown) {
    const parsed = updateManagerProfileSchema.parse(data);

    try {
      return await db.transaction(async (tx) => {
        const profile = await this.managerRepo.findById(id, tx);

        if (!profile) {
          throw new AppError("Manager profile not found.", 404, "NOT_FOUND");
        }

        const userUpdates: UpdateManagerUser = {
          ...(parsed.name !== undefined && { name: parsed.name }),
          ...(parsed.email !== undefined && { email: parsed.email }),
          ...(parsed.phoneNumber !== undefined && {
            phoneNumber: parsed.phoneNumber,
          }),
          ...(parsed.image !== undefined && { image: parsed.image }),
          ...(parsed.avatarFileId !== undefined && {
            avatarFileId: parsed.avatarFileId,
          }),
        };

        if (Object.keys(userUpdates).length > 0) {
          if (parsed.email !== undefined) {
            const existingUser = await this.managerRepo.findUserByEmail(
              parsed.email,
              tx,
            );

            if (existingUser && existingUser.id !== profile.userId) {
              throw new AppError(
                "An account with this email already exists.",
                409,
                "DUPLICATE_EMAIL",
                "email",
              );
            }
          }

          await this.managerRepo.updateManagerUser(
            profile.userId,
            userUpdates,
            tx,
          );
        }

        if (parsed.employeeCode !== undefined) {
          const updated = await this.managerRepo.update(
            id,
            { employeeCode: parsed.employeeCode },
            tx,
          );

          if (!updated) {
            throw new AppError("Manager profile not found.", 404, "NOT_FOUND");
          }
        }

        return {
          ...profile,
          ...(parsed.employeeCode !== undefined && {
            employeeCode: parsed.employeeCode,
          }),
        };
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // ------------------------------------------------
  // Manager Update Own Profile
  // ------------------------------------------------

  async updateOwnProfile(userId: string, input: UpdateOwnManagerProfileInput) {
    const data = updateOwnManagerProfileSchema.parse(input);

    const managerProfile = await this.managerRepo.findByUserId(userId);

    if (!managerProfile) {
      throw new AppError(
        "Manager profile not found for this user.",
        404,
        "NOT_FOUND",
      );
    }

    const updates: UpdateOwnManagerProfile = {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.phoneNumber !== undefined && { phoneNumber: data.phoneNumber }),
      ...(data.image !== undefined && { image: data.image }),
      ...(data.avatarFileId !== undefined && {
        avatarFileId: data.avatarFileId,
      }),
    };

    try {
      const updatedUser = await this.managerRepo.updateUserProfile(
        userId,
        updates,
      );

      if (!updatedUser) {
        throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
      }

      return updatedUser;
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.handleDbError(error);
    }
  }

  // ------------------------------------------------
  // Delete Manager Profile (1 DB query)
  // ------------------------------------------------

  async deleteProfile(id: string) {
    const deleted = await this.managerRepo.delete(id);

    if (!deleted) {
      throw new AppError("Manager profile not found.", 404, "NOT_FOUND");
    }

    return deleted;
  }
}

export const managerService = new ManagerService();
