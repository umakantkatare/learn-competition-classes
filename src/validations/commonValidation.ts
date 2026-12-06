import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid ID");

export const trimmedString = (label: string, min = 1, max = 255) =>
  z
    .string()
    .trim()
    .min(min, `${label} is required`)
    .max(max, `${label} is too long`);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must be lowercase alphanumeric with hyphens",
  );

export const priceSchema = z.coerce
  .number()
  .min(0, "Price cannot be negative")
  .multipleOf(0.01, "Max 2 decimal places allowed");
