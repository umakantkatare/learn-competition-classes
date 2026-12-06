import { getUploadAuthParams } from "@imagekit/next/server";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { handleApiError } from "@/helper/errors/handle-api-error";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

// GET /api/upload-auth
export async function GET() {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Authentication required.",
          error: "Authentication required.",
        },
        {
          status: 401,
          headers: NO_STORE_HEADERS,
        },
      );
    }

    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
    const publicKey = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY;

    if (!privateKey || !publicKey) {
      console.error("[IMAGEKIT_AUTH] ImageKit environment variables are missing.");

      return NextResponse.json(
        {
          success: false,
          code: "IMAGEKIT_CONFIG_ERROR",
          message: "ImageKit is not configured.",
          error: "ImageKit is not configured.",
        },
        {
          status: 500,
          headers: NO_STORE_HEADERS,
        },
      );
    }

    const authParams = getUploadAuthParams({
      privateKey,
      publicKey,
    });

    return NextResponse.json(
      {
        ...authParams,
        publicKey,
      },
      {
        status: 200,
        headers: NO_STORE_HEADERS,
      },
    );
  } catch (error: unknown) {
    return handleApiError(error);
  }
}