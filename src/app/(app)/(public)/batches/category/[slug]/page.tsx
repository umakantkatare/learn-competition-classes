import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BatchCard } from "@/components/batches/batch-card";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import {
  canonicalUrl,
  createBreadcrumbStructuredData,
  createPageMetadata,
  truncateDescription,
} from "@/lib/seo";
import { getPublishedCategoryBySlug } from "@/server/services/seo/seo-service";

export const revalidate = 300;

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

function getBreadcrumbs(name: string, slug: string) {
  return [
    { name: "Home", pathname: "/" },
    { name: "Courses & Batches", pathname: "/batches" },
    { name: `${name} Batches`, pathname: `/batches/category/${slug}` },
  ];
}

function getCategoryDescription(name: string) {
  return `Explore published ${name} exam preparation batches at LCC Institute in Bhind, Madhya Pradesh. Compare course details, schedules, and fees.`;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const categoryData = await getPublishedCategoryBySlug(slug);

  if (!categoryData) notFound();

  const description = getCategoryDescription(categoryData.category.name);
  const metadata = createPageMetadata({
    title: `${categoryData.category.name} Exam Preparation Batches`,
    description,
    pathname: `/batches/category/${categoryData.category.slug}`,
  });

  if (categoryData.batches.length === 0) {
    metadata.robots = {
      index: false,
      follow: true,
      googleBot: { index: false, follow: true },
    };
  }

  return metadata;
}

export default async function CategoryBatchesPage({
  params,
}: CategoryPageProps) {
  const { slug } = await params;
  const categoryData = await getPublishedCategoryBySlug(slug);

  if (!categoryData) notFound();

  const { category, batches } = categoryData;
  const breadcrumbs = getBreadcrumbs(category.name, category.slug);
  const description = getCategoryDescription(category.name);
  const categoryUrl = canonicalUrl(`/batches/category/${category.slug}`);

  return (
    <main className="container mx-auto min-h-[60vh] max-w-7xl px-4 py-8 md:py-10">
      <JsonLd data={createBreadcrumbStructuredData(breadcrumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `${category.name} Exam Preparation Batches`,
          description: truncateDescription(description),
          url: categoryUrl,
          ...(batches.length > 0
            ? {
                mainEntity: {
                  "@type": "ItemList",
                  itemListElement: batches.map((batch, index) => ({
                    "@type": "ListItem",
                    position: index + 1,
                    url: canonicalUrl(`/batches/${batch.slug}`),
                    name: batch.title,
                  })),
                },
              }
            : {}),
        }}
      />
      <Breadcrumbs items={breadcrumbs} />

      <section className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          {category.name} Batches
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground md:text-base">
          Explore {category.name} preparation batches and find a course for
          your exam preparation.
        </p>
      </section>

      {batches.length > 0 ? (
        <section
          aria-label={`${category.name} preparation batches`}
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
            There are currently no published batches for {category.name}.
          </p>
          <Link
            href="/batches"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Explore all batches
          </Link>
        </section>
      )}
    </main>
  );
}
