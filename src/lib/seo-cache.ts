import "server-only";

import { revalidatePath } from "next/cache";

export function revalidatePublicSeoRoutes() {
  revalidatePath("/");
  revalidatePath("/batches");
  revalidatePath("/batches/[slug]", "page");
  revalidatePath("/batches/category/[slug]", "page");
  revalidatePath("/sitemap.xml");
}
