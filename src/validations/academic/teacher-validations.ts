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

const subjectIdsSchema = z
  .array(z.string().uuid("Invalid subject ID."))
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Duplicate subject IDs are not allowed.",
  );

const newSubjectsSchema = z
  .array(
    z
      .string()
      .refine((value) => value === value.trim(), "Subject name cannot have leading or trailing whitespace.")
      .trim()
      .min(1, "Subject name is required.")
      .max(50, "Subject cannot exceed 50 characters."),
  )
  .refine(
    (subjects) =>
      new Set(subjects.map((s) => s.toLowerCase())).size === subjects.length,
    "Duplicate new subjects are not allowed.",
  );

const baseTeacherObject = z.object({
  image: z
    .string()
    .trim()
    .url("Please provide a valid profile image URL.")
    .optional()
    .nullable(),

  avatarFileId: z
    .string()
    .trim()
    .min(1, "Invalid avatar file ID.")
    .optional()
    .nullable(),

  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Name cannot exceed 100 characters."),

  email: emailSchema,

  phoneNumber: phoneNumberSchema,

  bio: z
    .string()
    .trim()
    .max(2000, "Bio cannot exceed 2000 characters.")
    .optional()
    .nullable(),

  experienceYears: z.coerce
    .number()
    .int("Experience must be a whole number.")
    .min(0, "Experience cannot be negative."),

  qualification: z
    .string()
    .trim()
    .max(200, "Qualification cannot exceed 200 characters.")
    .optional()
    .nullable(),
});

export const createTeacherSchema = baseTeacherObject
  .extend({
    experienceYears: baseTeacherObject.shape.experienceYears.default(1),
    subjectIds: subjectIdsSchema.default([]),
    newSubjects: newSubjectsSchema.default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const totalSubjects = data.subjectIds.length + data.newSubjects.length;

    if (totalSubjects < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["subjectIds"],
        message: "Select or add at least one subject.",
      });
    }

    if (totalSubjects > 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["subjectIds"],
        message: "You can assign a maximum of 10 subjects.",
      });
    }
  });

export const updateTeacherSchema = baseTeacherObject
  .partial()
  .extend({
    subjectIds: subjectIdsSchema.optional(),
    newSubjects: newSubjectsSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    // Sirf tab validate karo jab subjects update ho rahe hon
    if (data.subjectIds !== undefined || data.newSubjects !== undefined) {
      const totalSubjects =
        (data.subjectIds?.length ?? 0) + (data.newSubjects?.length ?? 0);

      if (totalSubjects < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["subjectIds"],
          message: "Select or add at least one subject.",
        });
      }

      if (totalSubjects > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["subjectIds"],
          message: "You can assign a maximum of 10 subjects.",
        });
      }
    }
  });

export type CreateTeacherInput = z.input<typeof createTeacherSchema>;
export type CreateTeacherPayload = z.output<typeof createTeacherSchema>;
export type UpdateTeacherInput = z.input<typeof updateTeacherSchema>;
export type UpdateTeacherPayload = z.output<typeof updateTeacherSchema>;
