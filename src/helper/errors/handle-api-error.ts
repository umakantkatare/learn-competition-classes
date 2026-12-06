import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./app-error";

export function handleApiError(error: unknown) {
  if (error instanceof SyntaxError) {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_JSON",
        message: "Invalid JSON body.",
        error: "Invalid JSON body.",
      },
      { status: 400 },
    );
  }

  if (error instanceof ZodError) {
    const firstMessage = error.issues[0]?.message ?? "Invalid input.";
    return NextResponse.json(
      {
        success: false,
        code: "VALIDATION_ERROR",
        message: firstMessage,
        error: firstMessage,
        errors: error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        code: error.code,
        message: error.message,
        error: error.message,
        ...(error.field ? { field: error.field } : {}),
      },
      { status: error.statusCode },
    );
  }

  console.error("[API_ERROR]", error);
  return NextResponse.json(
    {
      success: false,
      code: "INTERNAL_SERVER_ERROR",
      message: "Something went wrong. Please try again.",
      error: "Something went wrong. Please try again.",
    },
    { status: 500 },
  );
}