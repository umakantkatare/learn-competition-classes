import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/seo";
import { getSitemapContent } from "@/server/services/seo/seo-service";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { batches, categories } = await getSitemapContent();

  return [
    {
      url: canonicalUrl("/"),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: canonicalUrl("/about"),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: canonicalUrl("/contact"),
      changeFrequency: "yearly",
      priority: 0.6,
    },
    {
      url: canonicalUrl("/batches"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...categories.map((category) => ({
      url: canonicalUrl(`/batches/category/${category.slug}`),
      lastModified: category.lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...batches.map((batch) => ({
      url: canonicalUrl(`/batches/${batch.slug}`),
      lastModified: batch.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
