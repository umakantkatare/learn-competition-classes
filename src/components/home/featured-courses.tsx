import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BatchCard } from "@/components/batches/batch-card";
import { batchService } from "@/server/services/academic/batch-service";

const DEFAULT_FEATURED_BATCH_LIMIT = 3;

type FeaturedCoursesProps = {
  limit?: number;
};

function FeaturedCoursesEmpty() {
  return (
    <section className="bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card p-10 text-center">
        <h3 className="text-lg font-semibold text-foreground">
          No Courses Available
        </h3>
        <p className="max-w-md text-sm text-muted-foreground">
          New batches will be available soon. Stay tuned!
        </p>
        <Link
          href="/batches"
          className="mt-2 inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted"
        >
          Explore Batches
          <ArrowRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}

export async function FeaturedCourses({
  limit = DEFAULT_FEATURED_BATCH_LIMIT,
}: FeaturedCoursesProps) {
  const batches = await batchService.getAllPublishedBatches();
  const featuredBatches = batches.slice(0, limit);

  if (featuredBatches.length === 0) return <FeaturedCoursesEmpty />;

  return (
    <section className="bg-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="shrink-0">
            <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              Featured <span className="text-primary">Courses</span>
            </h2>
            <div className="mt-2 h-1 w-12 rounded-full bg-primary" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <p className="text-xs text-muted-foreground sm:text-sm">
              Explore published courses for competitive exam preparation.
            </p>
            <Link
              href="/batches"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary transition-colors hover:opacity-80"
            >
              View All
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredBatches.map((batch) => (
            <BatchCard key={batch.id} batch={batch} />
          ))}
        </div>
      </div>
    </section>
  );
}
