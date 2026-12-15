import type { ReactNode } from "react";
import type { Metadata } from "next";
import { createNoIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...createNoIndexMetadata("Account"),
  title: {
    default: "Account",
    template: "%s | LCC Institute",
  },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return children;
}
