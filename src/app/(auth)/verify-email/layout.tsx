import type { ReactNode } from "react";
import { createNoIndexMetadata } from "@/lib/seo";

export const metadata = createNoIndexMetadata("Verify Email");

export default function VerifyEmailLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
