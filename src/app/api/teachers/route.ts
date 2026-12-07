import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { TeacherService } from "@/server/services/academic/teacher-service";
import { requireAdminOrManager } from "@/lib/authorize";
import {
  createTeacherAuthUser,
  deleteTeacherAuthUser,
} from "@/helper/createTeacherAuthUser";
import { createTeacherSchema } from "@/validations/academic/teacher-validations";
import { handleApiError } from "@/helper/errors/handle-api-error";

const teacherService = new TeacherService();

// GET /api/teachers?userId=<id>
export async function GET(req: NextRequest) {
  try {
    const userId = req.nextUrl.searchParams.get("userId");

    // Fetch a specific teacher profile by userId
    if (userId !== null) {
      const normalizedUserId = userId.trim();

      if (!normalizedUserId) {
        return NextResponse.json(
          {
            success: false,
            code: "INVALID_USER_ID",
            message: "userId cannot be empty.",
            error: "userId cannot be empty.",
          },
          { status: 400 },
        );
      }

      const profile = await teacherService.getProfileByUserId(normalizedUserId);

      return NextResponse.json(
        {
          success: true,
          message: "Teacher profile fetched successfully.",
          data: profile,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    // List all teachers (Admin / Manager only)
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "Unauthorized: Admin or Manager access required.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const teachers = await teacherService.getAllTeachers();

    return NextResponse.json(
      {
        success: true,
        message: "Teachers fetched successfully.",
        count: teachers.length,
        data: teachers,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

// POST /api/teachers (Admin / Manager only)
export async function POST(req: NextRequest) {
  try {
    const access = await requireAdminOrManager();

    if (!access.authorized) {
      const message =
        access.status === 401
          ? "Authentication required."
          : "Unauthorized: Admin or Manager access required.";

      return NextResponse.json(
        { success: false, message, error: message },
        { status: access.status },
      );
    }

    const requestHeaders = await headers();
    const body: unknown = await req.json();
    const validatedData = createTeacherSchema.parse(body);

    const newProfile = await teacherService.createProfile(validatedData, {
      createAuthUser: (input) =>
        createTeacherAuthUser({
          ...input,
          headers: requestHeaders,
        }),
      deleteAuthUser: deleteTeacherAuthUser,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Teacher profile created successfully.",
        data: newProfile,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    if (error instanceof APIError) {
      return NextResponse.json(
        {
          success: false,
          code: error.body?.code ?? "AUTH_ERROR",
          message: error.message,
          error: error.message,
        },
        { status: error.statusCode },
      );
    }

    return handleApiError(error);
  }
}