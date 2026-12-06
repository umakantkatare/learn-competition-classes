import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, getSession, requireAdmin } from "@/lib/authorize";
import { ManagerService } from "@/server/services/academic/manager-service";
import { updateManagerProfileSchema } from "@/validations/academic/manager-validations";
import { handleApiError } from "@/helper/errors/handle-api-error";

const managerService = new ManagerService();
const uuidSchema = z.string().trim().uuid("Invalid manager profile ID.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

  return handleApiError(error);
}

// GET /api/managers/:id (Admin or owner)
export async function GET(_req: NextRequest, { params }: RouteContext) {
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

    const id = uuidSchema.parse((await params).id);
    const profile = await managerService.getProfileById(id);

    const isAdmin = session.user.role?.toLowerCase() === "admin";
    const isOwner = profile.userId === session.user.id;

    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        {
          success: false,
          code: "FORBIDDEN",
          message: "You cannot access this manager profile.",
          error: "You cannot access this manager profile.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Manager profile fetched successfully.",
        data: profile,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleManagerError(error);
  }
}

// PATCH /api/managers/:id (Admin only)
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    await requireAdmin();

    const id = uuidSchema.parse((await params).id);
    const body: unknown = await req.json();
    const validatedData = updateManagerProfileSchema.parse(body);

    const updatedProfile = await managerService.updateManagerProfile(
      id,
      validatedData,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Manager profile updated successfully.",
        data: updatedProfile,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleManagerError(error);
  }
}

// DELETE /api/managers/:id (Admin only — deletes profile, not auth user)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    await requireAdmin();

    const id = uuidSchema.parse((await params).id);
    const deletedProfile = await managerService.deleteProfile(id);

    return NextResponse.json(
      {
        success: true,
        message: "Manager profile deleted successfully.",
        data: deletedProfile,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    return handleManagerError(error);
  }
}