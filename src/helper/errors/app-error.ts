export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly field?: string;

  constructor(
    message: string,
    statusCode = 400,
    code = "BAD_REQUEST",
    field?: string,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.field = field;
  }
}

interface PgErrorShape {
  code?: string;
  constraint?: string;
  detail?: string;
  cause?: PgErrorShape;
}

export function getPgError(error: unknown): PgErrorShape | null {
  if (!error || typeof error !== "object") return null;
  const err = error as PgErrorShape;
  if (err.code) return err;
  if (err.cause?.code) return err.cause;
  return null;
}