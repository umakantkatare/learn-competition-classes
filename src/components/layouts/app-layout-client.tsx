import type { ReactNode } from "react";

interface AppLayoutClientProps {
  children: ReactNode;
  navbar: ReactNode;
  footer: ReactNode;
}

export default function AppLayoutClient({
  children,
  navbar,
  footer,
}: AppLayoutClientProps) {
  return (
    <>
      {navbar}
      {children}
      {footer}
    </>
  );
}
