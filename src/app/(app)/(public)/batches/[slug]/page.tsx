import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BatchDetailsClient } from "@/components/batches/batch-details-client";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import {
  canonicalUrl,
  createBreadcrumbStructuredData,
  createPageMetadata,
  SITE_URL,
  SITE_NAME,
} from "@/lib/seo";
import { getPublishedBatchBySlug } from "@/server/services/seo/seo-service";

export const revalidate = 300;

type BatchPageProps = {
  params: Promise<{ slug: string }>;
};

function getBatchDescription(batch: { title: string; description: string }) {
  return (
    batch.description.trim() ||
    `${batch.title} at LCC Institute. Review course details, schedule, and enrollment options.`
  );
}

export async function generateMetadata({
  params,
}: BatchPageProps): Promise<Metadata> {
  const { slug } = await params;
  const batch = await getPublishedBatchBySlug(slug);

  if (!batch) notFound();

  return createPageMetadata({
    title: batch.title,
    description: getBatchDescription(batch),
    pathname: `/batches/${batch.slug}`,
    image: batch.thumbnail || undefined,
    imageAlt: `${batch.title} course`,
  });
}

function createCourseStructuredData(batch: NonNullable<
  Awaited<ReturnType<typeof getPublishedBatchBySlug>>
>) {
  const courseUrl = canonicalUrl(`/batches/${batch.slug}`);
  const originalPrice = Number(batch.originalPrice);
  const discountPrice = Number(batch.discountPrice);
  const price = batch.isFree
    ? 0
    : discountPrice > 0
      ? discountPrice
      : originalPrice;
  const instructors = [
    ...new Map(
      batch.subjects.flatMap((subject) =>
        subject.teachers.map((teacher) => [
          teacher.teacherId,
          {
            "@type": "Person",
            name: teacher.user.name,
          },
        ]),
      ),
    ).values(),
  ];

  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${courseUrl}#course`,
    name: batch.title,
    description: getBatchDescription(batch),
    url: courseUrl,
    image: batch.thumbnail
      ? new URL(batch.thumbnail, SITE_URL).toString()
      : undefined,
    provider: { "@id": `${SITE_URL}/#organization`, name: SITE_NAME },
    inLanguage:
      batch.medium === "HINGLISH"
        ? ["Hindi", "English"]
        : batch.medium === "HINDI"
          ? "Hindi"
          : "English",
    isAccessibleForFree: batch.isFree,
    offers: {
      "@type": "Offer",
      url: courseUrl,
      priceCurrency: "INR",
      price,
    },
    ...(instructors.length > 0
      ? { instructor: instructors.length === 1 ? instructors[0] : instructors }
      : {}),
  };
}

export default async function BatchDetailsPage({ params }: BatchPageProps) {
  const { slug } = await params;
  const batch = await getPublishedBatchBySlug(slug);

  if (!batch) notFound();

  const breadcrumbs = [
    { name: "Home", pathname: "/" },
    { name: "Courses & Batches", pathname: "/batches" },
    { name: batch.title, pathname: `/batches/${batch.slug}` },
  ];

  return (
    <>
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 md:px-6">
        <JsonLd data={createBreadcrumbStructuredData(breadcrumbs)} />
        <JsonLd data={createCourseStructuredData(batch)} />
        <Breadcrumbs items={breadcrumbs} />
      </div>
      <BatchDetailsClient batch={batch} />
    </>
  );
}
