
import Link from "next/link";
import { supportLinks } from "@/data/footer.data";

export function FooterSupport() {
  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      {/* Heading */}
      <h3 className="text-sm font-semibold text-white sm:text-base">
        Support
      </h3>

      {/* Gold underline */}
      <div className="h-1 w-10 rounded-full bg-[#D4AF37]" />

      {/* Support Labels */}
      <ul className="flex flex-col gap-2 sm:gap-3">
        {supportLinks.map((link) => (
          <li key={link.label}>
            <Link
              href={link.href}
              className="
                block w-fit max-w-full
                py-1 break-words
                text-xs leading-5 text-white/65
                transition-colors hover:text-brand-primary
                focus-visible:outline-none focus-visible:text-brand-primary
                sm:text-sm sm:leading-6
              "
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
