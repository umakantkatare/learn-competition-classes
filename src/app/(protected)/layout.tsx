import type { ReactNode } from "react";
import type { Metadata } from "next";
import { createNoIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...createNoIndexMetadata("Learning Portal"),
  title: {
    default: "Learning Portal",
    template: "%s | LCC Institute",
  },
};

export default function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
