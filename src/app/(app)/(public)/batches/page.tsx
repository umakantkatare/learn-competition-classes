import Link from "next/link";
import { BatchCard } from "@/components/batches/batch-card";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { batchService } from "@/server/services/academic/batch-service";
import {
  createBreadcrumbStructuredData,
  createPageMetadata,
} from "@/lib/seo";

export const revalidate = 300;

const breadcrumbs = [
  { name: "Home", pathname: "/" },
  { name: "Courses & Batches", pathname: "/batches" },
];

export const metadata = createPageMetadata({
  title: "Competitive Exam Courses & Batches",
  description:
    "Explore published LCC Institute preparation batches for competitive examinations. Compare course details, schedules, and fees.",
  pathname: "/batches",
});

export default async function BatchesPage() {
  const batches = await batchService.getAllPublishedBatches();

  return (
    <main className="container mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <JsonLd data={createBreadcrumbStructuredData(breadcrumbs)} />
      <Breadcrumbs items={breadcrumbs} />

      <section className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Courses &amp; Batches
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          Find a preparation batch for your examination and review its course
          details, schedule, and enrollment options.
        </p>
      </section>

      {batches.length > 0 ? (
        <section
          aria-label="Available courses and batches"
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {batches.map((batch) => (
            <BatchCard key={batch.id} batch={batch} />
          ))}
        </section>
      ) : (
        <section className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-5 text-center">
          <h2 className="text-lg font-semibold">No batches available</h2>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            There are currently no published batches. Please check back later
            for upcoming courses.
          </p>
          <Link
            href="/contact"
            className="mt-6 inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Contact LCC Institute
          </Link>
        </section>
      )}
    </main>
  );
}
