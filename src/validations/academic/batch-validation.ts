import { z } from "zod";
import { batchMediumEnum, batchStatusEnum } from "@/db/schema/academic-enums";

export const batchMediumSchema = z.enum(batchMediumEnum.enumValues);
export const batchStatusSchema = z.enum(batchStatusEnum.enumValues);

export const idSchema = z.string().trim().uuid("Invalid ID");

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(120, "Slug must not exceed 120 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers, and single hyphens only",
  );

export const decimalSchema = z
  .union([z.string(), z.number()])
  .refine(
    (value) =>
      String(value).trim() !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0,
    { message: "Must be a valid non-negative amount" },
  )
  .transform((value) => Number(value).toFixed(2));

function formatIndiaDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export function getTodayInIndia(): string {
  return formatIndiaDate(new Date());
}

function isValidStartDate(date: Date): boolean {
  return formatIndiaDate(date) >= getTodayInIndia();
}

const requiredUrlSchema = z.string().trim().url("Must be a valid URL");

const optionalUrlSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().url("Must be a valid URL").nullable().optional(),
);

const requiredDateSchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.date({
    error: "A valid date is required",
  }),
);

const optionalDateSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.coerce.date().nullable().optional(),
);

const optionalValiditySchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.coerce.number().int().positive().nullable().optional(),
);

export const batchFeaturesSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Feature cannot be empty")
      .max(150, "Feature must not exceed 150 characters"),
  )
  .refine(
    (features) => new Set(features).size === features.length,
    "Duplicate features are not allowed",
  );

export const batchSubjectAssignmentSchema = z
  .object({
    subjectId: idSchema,
    sortOrder: z.coerce.number().int().min(1).default(1),
    teacherIds: z
      .array(idSchema)
      .default([])
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate teachers are not allowed for the same subject",
      ),
  })
  .strict();

export const batchSubjectsListSchema = z
  .array(batchSubjectAssignmentSchema)
  .refine(
    (items) => new Set(items.map((i) => i.subjectId)).size === items.length,
    "Duplicate subjects are not allowed in a batch",
  );

// Base object bina .default() ke (updateBatchSchema ke liye safe)
const baseBatchFields = z.object({
  examinationId: idSchema,

  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(200, "Title must not exceed 200 characters"),

  slug: slugSchema,

  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters"),

  features: batchFeaturesSchema,

  subjects: batchSubjectsListSchema,

  thumbnail: requiredUrlSchema,
  thumbnailFileId: z.string().trim().nullable().optional(),

  previewVideo: optionalUrlSchema,
  previewVideoFileId: z.string().trim().nullable().optional(),

  originalPrice: decimalSchema,
  discountPrice: decimalSchema,

  isFree: z.boolean(),

  startDate: requiredDateSchema,
  expiryDate: optionalDateSchema,
  validityMonths: optionalValiditySchema,

  medium: batchMediumSchema,
  status: batchStatusSchema,

  isPublished: z.boolean(),
});

// Create & Form ke liye defaults applied
const batchFormBaseSchema = baseBatchFields
  .extend({
    features: batchFeaturesSchema.default([]),
    subjects: batchSubjectsListSchema.default([]),
    isFree: z.boolean().default(false),
    medium: batchMediumSchema.default("HINGLISH"),
    status: batchStatusSchema.default("UPCOMING"),
    isPublished: z.boolean().default(false),
  })
  .strict();

const batchUiFormBaseSchema = batchFormBaseSchema.extend({
  thumbnail: z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().trim().url("Must be a valid URL").nullable().optional(),
  ),
});

function validateBatchPricing(data: {
  isFree?: boolean;
  originalPrice?: string;
  discountPrice?: string;
}): { valid: boolean; message?: string } {
  const { isFree, originalPrice, discountPrice } = data;

  if (
    isFree === true &&
    discountPrice !== undefined &&
    Number(discountPrice) !== 0
  ) {
    return {
      valid: false,
      message: "Free batch must have zero discount price",
    };
  }

  if (originalPrice !== undefined && discountPrice !== undefined) {
    if (Number(discountPrice) > Number(originalPrice)) {
      return {
        valid: false,
        message: "Discount price cannot be greater than original price",
      };
    }
  }

  return { valid: true };
}

function validateBatchSchedule(data: {
  expiryDate?: Date | null;
  validityMonths?: number | null;
}): boolean {
  const hasExpiryDate =
    data.expiryDate !== undefined && data.expiryDate !== null;

  const hasValidityMonths =
    data.validityMonths !== undefined && data.validityMonths !== null;

  return hasExpiryDate !== hasValidityMonths;
}

function validateBatchFields(
  data: {
    isFree?: boolean;
    originalPrice?: string;
    discountPrice?: string;
    startDate?: Date;
    expiryDate?: Date | null;
    validityMonths?: number | null;
  },
  ctx: z.RefinementCtx,
  options: {
    validateSchedule: boolean;
  },
) {
  const pricing = validateBatchPricing(data);
  if (!pricing.valid) {
    ctx.addIssue({
      code: "custom",
      message: pricing.message!,
      path: ["discountPrice"],
    });
  }

  if (options.validateSchedule && !validateBatchSchedule(data)) {
    ctx.addIssue({
      code: "custom",
      message: "Provide either expiry date or validity months, not both.",
      path: ["expiryDate"],
    });
  }

  if (data.startDate && data.expiryDate && data.expiryDate <= data.startDate) {
    ctx.addIssue({
      code: "custom",
      message: "Expiry date must be after the start date",
      path: ["expiryDate"],
    });
  }
}

export const createBatchSchema = batchFormBaseSchema.superRefine(
  (data, ctx) => {
    if (!isValidStartDate(data.startDate)) {
      ctx.addIssue({
        code: "custom",
        message: "Batch start date cannot be earlier than today's date",
        path: ["startDate"],
      });
    }

    validateBatchFields(data, ctx, {
      validateSchedule: true,
    });
  },
);

export const updateBatchSchema = baseBatchFields
  .partial()
  .strict()
  .superRefine((data, ctx) => {
    const hasScheduleField =
      data.expiryDate !== undefined || data.validityMonths !== undefined;

    validateBatchFields(data, ctx, {
      validateSchedule: hasScheduleField,
    });
  });

export function getBatchFormSchema(isEditing: boolean) {
  return batchUiFormBaseSchema.superRefine((data, ctx) => {
    if (!isEditing && !isValidStartDate(data.startDate)) {
      ctx.addIssue({
        code: "custom",
        message: "Batch start date cannot be earlier than today's date",
        path: ["startDate"],
      });
    }

    validateBatchFields(data, ctx, {
      validateSchedule: true,
    });
  });
}

export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type UpdateBatchInput = z.infer<typeof updateBatchSchema>;
export type CreateBatchFormInput = z.input<typeof createBatchSchema>;
export type BatchFormSchema = ReturnType<typeof getBatchFormSchema>;
export type BatchFormValues = z.input<BatchFormSchema>;
export type BatchFormOutput = z.output<BatchFormSchema>;
