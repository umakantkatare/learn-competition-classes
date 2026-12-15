import ForgotPassword from "@/components/auth/forgot-password";

const ForgotPasswordPage = () => {
  return <ForgotPassword />;
};

export default ForgotPasswordPage;
import { createNoIndexMetadata } from "@/lib/seo";

export const metadata = createNoIndexMetadata("Forgot Password");
