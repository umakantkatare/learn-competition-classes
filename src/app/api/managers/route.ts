import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { AuthorizationError, getSession, requireAdmin } from "@/lib/authorize";
import { ManagerService } from "@/server/services/academic/manager-service";
import { createManagerSchema } from "@/validations/academic/manager-validations";
import {
  createManagerAuthUser,
  deleteManagerAuthUser,
} from "@/helper/createManagerAuthUser";
import { handleApiError } from "@/helper/errors/handle-api-error";

const managerService = new ManagerService();

function handleManagerError(error: unknown) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      {
        success: false,
        code: error.code,
        message: error.message,
        error: error.message,
      },
      {
        status: error.code === "UNAUTHORIZED" ? 401 : 403,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  if (error instanceof APIError) {
    return NextResponse.json(
      {
        success: false,
        code: error.body?.code ?? "AUTH_ERROR",
        message: error.message,
        error: error.message,
      },
      {
        status: error.statusCode,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  return handleApiError(error);
}

// GET /api/managers | GET /api/managers?userId=<userId>
export async function GET(req: NextRequest) {
  try {
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Authentication is required.",
          error: "Authentication is required.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const role = session.user.role?.toLowerCase();
    const isAdmin = role === "admin";
    const isManager = role === "manager";

    if (!isAdmin && !isManager) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "Access denied.",
          error: "Access denied.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const userId = req.nextUrl.searchParams.get("userId");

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

      if (!isAdmin && normalizedUserId !== session.user.id) {
        return NextResponse.json(
          {
            success: false,
            code: "FORBIDDEN",
            message: "You cannot access another manager's profile.",
            error: "You cannot access another manager's profile.",
          },
          { status: 403 },
        );
      }

      const profile = await managerService.getProfileByUserId(normalizedUserId);

      return NextResponse.json(
        {
          success: true,
          message: "Manager profile fetched successfully.",
          data: profile,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!isAdmin) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "Only administrators can fetch all managers.",
          error: "Only administrators can fetch all managers.",
        },
        { status: 403 },
      );
    }

    const managers = await managerService.getAllManagers();

    return NextResponse.json(
      {
        success: true,
        message: "Managers fetched successfully.",
        count: managers.length,
        data: managers,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleManagerError(error);
  }
}

// POST /api/managers (Admin only)
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();

    const body: unknown = await req.json();
    const validatedData = createManagerSchema.parse(body);
    const requestHeaders = await headers();

    const result = await managerService.createManager(validatedData, {
      createAuthUser: (input) =>
        createManagerAuthUser({
          ...input,
          headers: requestHeaders,
        }),
      deleteAuthUser: deleteManagerAuthUser,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Manager created successfully.",
        data: result,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleManagerError(error);
  }
}