import type { ReactNode } from "react";
import { createNoIndexMetadata } from "@/lib/seo";

export const metadata = createNoIndexMetadata("Demo Video");

export default function DemoLayout({ children }: { children: ReactNode }) {
  return children;
}
