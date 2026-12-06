import { ZodError } from "zod";
import { AppError } from "./app-error";

export type ActionResult<T = void> = {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  code?: string;
  field?: string;
  errors?: Record<string, string[] | undefined>;
  status?: number;
};

export function handleActionError<T = never>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const firstMessage = error.issues[0]?.message ?? "Invalid input.";
    return {
      success: false,
      code: "VALIDATION_ERROR",
      message: firstMessage,
      error: firstMessage,
      errors: error.flatten().fieldErrors,
      status: 400,
    };
  }

  if (error instanceof AppError) {
    return {
      success: false,
      code: error.code,
      message: error.message,
      error: error.message,
      ...(error.field ? { field: error.field } : {}),
      status: error.statusCode,
    };
  }

  console.error("[SERVER_ACTION_ERROR]", error);
  return {
    success: false,
    code: "INTERNAL_SERVER_ERROR",
    message: "Something went wrong. Please try again.",
    error: "Something went wrong. Please try again.",
    status: 500,
  };
}