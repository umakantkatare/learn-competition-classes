import { USER_ROLES } from "@/lib/permissions";
import { pgEnum } from "drizzle-orm/pg-core";

export const batchMediumEnum = pgEnum("batch_medium", [
  "HINDI",
  "ENGLISH",
  "HINGLISH",
]);

export const batchStatusEnum = pgEnum("batch_status", [
  "UPCOMING",
  "ONGOING",
  "COMPLETED",
]);

export const lectureTypeEnum = pgEnum("lecture_type", ["LIVE", "VOD"]);

export const orderStatusEnum = pgEnum("order_status", [
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "SUCCESS",
  "FAILED",
  "PENDING",
  "REFUNDED",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "UPI",
  "CARD",
  "NETBANKING",
  "WALLET",
  "EMI",
  "OTHER",
]);

export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "ACTIVE",
  "EXPIRED",
  "REFUNDED",
]);

export const userRoleEnum = pgEnum("user_role", USER_ROLES);

// import { USER_ROLES } from "@/lib/permissions";
// import { pgEnum } from "drizzle-orm/pg-core";

// export const batchMediumEnum = pgEnum("batch_medium", [
//   "HINDI",
//   "ENGLISH",
//   "HINGLISH",
// ]);

// export const batchStatusEnum = pgEnum("batch_status", [
//   "UPCOMING",
//   "ONGOING",
//   "COMPLETED",
// ]);

// export const lectureTypeEnum = pgEnum("lecture_type", ["LIVE", "VOD"]);

// export const lectureStatusEnum = pgEnum("lecture_status", [
//   "UPCOMING",
//   "LIVE",
//   "PROCESSING",
//   "COMPLETED",
//   "CANCELLED",
// ]);

// export const orderStatusEnum = pgEnum("order_status", [
//   "PENDING",
//   "PAID",
//   "FAILED",
//   "CANCELLED",
// ]);

// export const paymentStatusEnum = pgEnum("payment_status", [
//   "SUCCESS",
//   "FAILED",
//   "PENDING",
//   "REFUNDED",
// ]);

// export const paymentMethodEnum = pgEnum("payment_method", [
//   "UPI",
//   "CARD",
//   "NETBANKING",
//   "WALLET",
//   "EMI",
//   "OTHER",
// ]);

// export const enrollmentStatusEnum = pgEnum("enrollment_status", [
//   "ACTIVE",
//   "EXPIRED",
//   "REFUNDED",
// ]);

// export const userRoleEnum = pgEnum(
//   "user_role",
//   USER_ROLES
// );
