import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import {
  createBreadcrumbStructuredData,
  createPageMetadata,
} from "@/lib/seo";

const breadcrumbs = [
  { name: "Home", pathname: "/" },
  { name: "About LCC Institute", pathname: "/about" },
];

export const metadata = createPageMetadata({
  title: "About LCC Institute",
  description:
    "Learn about LCC Institute, a competitive examination preparation institute based in Bhind, Madhya Pradesh, offering bilingual Hindi-English classes.",
  pathname: "/about",
});

export default function AboutPage() {
  return (
    <main className="container mx-auto min-h-[60vh] max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <JsonLd data={createBreadcrumbStructuredData(breadcrumbs)} />
      <Breadcrumbs items={breadcrumbs} />

      <article className="space-y-8">
        <header className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            About LCC Institute
          </h1>
          <p className="text-base leading-7 text-muted-foreground sm:text-lg">
            LCC (Learn Competition Classes) Institute is based in Bhind, Madhya
            Pradesh, and focuses on preparation for competitive examinations.
          </p>
        </header>

        <section className="max-w-3xl space-y-3">
          <h2 className="text-xl font-semibold">Our classes</h2>
          <p className="leading-7 text-muted-foreground">
            LCC describes its classes as bilingual in Hindi and English. The
            institute also presents structured study plans, regular tests, and
            personal guidance as part of its exam-preparation approach. Course
            details and currently published batches are available in the
            courses section.
          </p>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/batches"
            className="inline-flex items-center rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Explore courses and batches
          </Link>
          <Link
            href="/contact"
            className="inline-flex items-center rounded-lg border px-5 py-3 text-sm font-semibold transition-colors hover:bg-muted"
          >
            Contact LCC Institute
          </Link>
        </div>
      </article>
    </main>
  );
}
