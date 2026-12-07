import type { ActionResult } from "./handle-action-error";

export class ActionError extends Error {
  public readonly code?: string;
  public readonly field?: string;
  public readonly errors?: Record<string, string[] | undefined>;
  public readonly status?: number;

  constructor(
    message: string,
    options?: {
      code?: string;
      field?: string;
      errors?: Record<string, string[] | undefined>;
      status?: number;
    },
  ) {
    super(message);
    this.name = "ActionError";
    this.code = options?.code;
    this.field = options?.field;
    this.errors = options?.errors;
    this.status = options?.status;
  }
}

export function unwrapActionResult<T>(
  result: ActionResult<T>,
  fallbackMessage: string,
): T {
  if (!result.success) {
    throw new ActionError(
      result.message || result.error || fallbackMessage,
      {
        code: result.code,
        field: result.field,
        errors: result.errors,
        status: result.status,
      },
    );
  }

  return result.data as T;
}