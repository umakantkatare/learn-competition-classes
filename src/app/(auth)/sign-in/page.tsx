import { SigninForm } from "@/components/auth/signin-form";
import { Poppins } from "next/font/google";
import { createNoIndexMetadata } from "@/lib/seo";

export const metadata = createNoIndexMetadata("Sign In");

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export default function SignIn() {
  return (
    <main
      className={`${poppins.className} flex min-h-screen items-center justify-center bg-amber-50/30 px-4 py-5 sm:px-6 sm:py-6`}
    >
      <SigninForm />
    </main>
  );
}
