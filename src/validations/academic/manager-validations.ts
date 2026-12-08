import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email("Please enter a valid email address.")
  .transform((email) => email.toLowerCase());

const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^(?:\+91[\-\s]?)?[6-9]\d{9}$/, "Please enter a valid mobile number.");

const employeeCodeSchema = z
  .string()
  .refine((value) => value === value.trim(), "Employee code cannot have leading or trailing whitespace.")
  .trim()
  .min(1, "Employee code is required.")
  .max(50, "Employee code cannot exceed 50 characters.");

const optionalUrlSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z
    .string()
    .trim()
    .url("Please provide a valid profile image URL.")
    .nullable()
    .optional(),
);

const optionalFileIdSchema = z.preprocess(
  (val) => (val === "" ? null : val),
  z.string().trim().min(1, "Invalid avatar file ID.").nullable().optional(),
);

// Admin: Create Manager
export const createManagerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters."),
    email: emailSchema,
    phoneNumber: phoneNumberSchema,
    employeeCode: employeeCodeSchema,
    image: optionalUrlSchema,
    avatarFileId: optionalFileIdSchema,
  })
  .strict();

export const createManagerProfileSchema = createManagerSchema;

// Admin: Update Manager Profile
export const updateManagerProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters.")
      .optional(),
    email: emailSchema.optional(),
    phoneNumber: phoneNumberSchema.optional(),
    employeeCode: employeeCodeSchema.optional(),
    image: optionalUrlSchema,
    avatarFileId: optionalFileIdSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update the manager.",
  });

// Manager: Update Own Profile
export const updateOwnManagerProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must contain at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters.")
      .optional(),
    phoneNumber: phoneNumberSchema.optional(),
    image: optionalUrlSchema,
    avatarFileId: optionalFileIdSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update your profile.",
  });

// Manager Email OTP
export const sendManagerEmailOtpSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const verifyManagerEmailOtpSchema = z
  .object({
    email: emailSchema,
    otp: z
      .string()
      .trim()
      .regex(/^[0-9]{6}$/, "OTP must be exactly 6 digits."),
  })
  .strict();

export type CreateManagerInput = z.input<typeof createManagerSchema>;
export type CreateManagerOutput = z.output<typeof createManagerSchema>;
export type CreateManagerProfileInput = CreateManagerInput;
export type CreateManagerProfileOutput = CreateManagerOutput;

export type UpdateManagerProfileInput = z.input<
  typeof updateManagerProfileSchema
>;
export type UpdateManagerProfileOutput = z.output<
  typeof updateManagerProfileSchema
>;

export type UpdateOwnManagerProfileInput = z.input<
  typeof updateOwnManagerProfileSchema
>;
export type UpdateOwnManagerProfileOutput = z.output<
  typeof updateOwnManagerProfileSchema
>;

export type SendManagerEmailOtpInput = z.input<
  typeof sendManagerEmailOtpSchema
>;
export type SendManagerEmailOtpOutput = z.output<
  typeof sendManagerEmailOtpSchema
>;

export type VerifyManagerEmailOtpInput = z.input<
  typeof verifyManagerEmailOtpSchema
>;
export type VerifyManagerEmailOtpOutput = z.output<
  typeof verifyManagerEmailOtpSchema
>;
