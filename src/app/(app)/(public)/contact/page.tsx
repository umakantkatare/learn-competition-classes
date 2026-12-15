import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { contactDetails } from "@/data/footer.data";
import { Clock } from "lucide-react";
import {
  createBreadcrumbStructuredData,
  createPageMetadata,
} from "@/lib/seo";

const breadcrumbs = [
  { name: "Home", pathname: "/" },
  { name: "Contact", pathname: "/contact" },
];

export const metadata = createPageMetadata({
  title: "Contact LCC Institute in Bhind",
  description:
    "Contact LCC Institute in Bhind, Madhya Pradesh, about competitive exam preparation batches. Find the institute address, phone, email, and working hours.",
  pathname: "/contact",
});

export default function ContactPage() {
  return (
    <main className="container mx-auto min-h-[60vh] max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <JsonLd data={createBreadcrumbStructuredData(breadcrumbs)} />
      <Breadcrumbs items={breadcrumbs} />

      <header className="mb-8 max-w-3xl space-y-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Contact LCC Institute
        </h1>
        <p className="text-base leading-7 text-muted-foreground">
          Contact LCC Institute in Bhind, Madhya Pradesh, for information about
          currently published competitive examination batches.
        </p>
      </header>

      <address className="grid not-italic gap-4 sm:grid-cols-2">
        {contactDetails.map(({ label, value, href, icon: Icon }) => (
          <a
            key={label}
            href={href}
            target={label === "Address" ? "_blank" : undefined}
            rel={label === "Address" ? "noopener noreferrer" : undefined}
            className="flex min-w-0 items-start gap-4 rounded-xl border bg-card p-5 transition-colors hover:border-primary/50"
          >
            <Icon
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="mt-1 block break-words text-sm text-muted-foreground">
                {value}
              </span>
            </span>
          </a>
        ))}

        <div className="flex min-w-0 items-start gap-4 rounded-xl border bg-card p-5">
          <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="text-sm font-semibold">Working Hours</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Mon – Sat: 9:00 AM – 6:00 PM
            </p>
          </div>
        </div>
      </address>
    </main>
  );
}
