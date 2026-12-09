import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

export const USER_ROLES = ["admin", "manager", "teacher", "student"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export function isValidUserRole(role: unknown): role is UserRole {
  return typeof role === "string" && USER_ROLES.some((value) => value === role);
}

export const ROLES = {
  ADMIN: "admin",
  MANAGER: "manager",
  TEACHER: "teacher",
  STUDENT: "student",
} as const satisfies Record<string, UserRole>;

export const DEFAULT_USER_ROLE: UserRole = "student";

const statement = {
  ...defaultStatements,
  teacherProfile: ["create", "read", "update", "delete"],
  batch: ["create", "read", "update", "delete"],
  liveClass: ["create", "read", "update", "delete"],
  enrollment: ["create", "read", "update"],
} as const;

export const ac = createAccessControl(statement);

export const adminRole = ac.newRole({
  ...adminAc.statements,
  teacherProfile: ["create", "read", "update", "delete"],
  batch: ["create", "read", "update", "delete"],
  liveClass: ["create", "read", "update", "delete"],
  enrollment: ["create", "read", "update"],
});

export const managerRole = ac.newRole({
  user: ["create", "set-role"],
  teacherProfile: ["create", "read", "update"],
  batch: ["create", "read", "update", "delete"],
  liveClass: ["read"],
  enrollment: ["create", "read", "update"],
});

export const teacherRole = ac.newRole({
  teacherProfile: ["read"],
  batch: ["read"],
  liveClass: ["create", "read", "update"],
  enrollment: ["read"],
});

export const studentRole = ac.newRole({
  batch: ["read"],
  liveClass: ["read"],
  enrollment: ["read"],
});
