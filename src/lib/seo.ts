import type { Metadata } from "next";

export const SITE_URL = "https://www.lccinstitute.com";
export const SITE_NAME = "LCC Institute";
export const SITE_DESCRIPTION =
  "Bilingual Hindi-English preparation classes for competitive examinations in Bhind, Madhya Pradesh. Explore published LCC courses and batches.";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/opengraph-image`;

type PageMetadataOptions = {
  title: string;
  description: string;
  pathname: string;
  image?: string;
  imageAlt?: string;
};

function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

export function canonicalUrl(pathname: string): string {
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const url = new URL(normalizedPath, SITE_URL);
  return url.pathname === "/" ? url.origin : url.toString();
}

export function truncateDescription(value: string, maxLength = 160): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;

  const cutoff = normalized.lastIndexOf(" ", maxLength - 1);
  return `${normalized.slice(0, cutoff > 0 ? cutoff : maxLength - 1).trimEnd()}…`;
}

export function createPageMetadata({
  title,
  description,
  pathname,
  image,
  imageAlt,
}: PageMetadataOptions): Metadata {
  const canonical = canonicalUrl(pathname);
  const imageUrl = image ? absoluteUrl(image) : DEFAULT_OG_IMAGE;
  const imageMetadata = {
    url: imageUrl,
    alt: imageAlt ?? `${title} | ${SITE_NAME}`,
    ...(!image ? { width: 1200, height: 630 } : {}),
  };

  return {
    title,
    description: truncateDescription(description),
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: canonical,
      siteName: SITE_NAME,
      title,
      description: truncateDescription(description),
      locale: "en_IN",
      images: [imageMetadata],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: truncateDescription(description),
      images: [imageUrl],
    },
  };
}

export function createNoIndexMetadata(title: string): Metadata {
  return {
    title,
    robots: {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
      },
    },
  };
}

export type BreadcrumbItem = {
  name: string;
  pathname: string;
};

export function createBreadcrumbStructuredData(
  items: BreadcrumbItem[],
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: canonicalUrl(item.pathname),
    })),
  };
}

export const organizationStructuredData: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  alternateName: "Learn Competition Classes",
  url: SITE_URL,
  logo: `${SITE_URL}/images/LCC-logo.png`,
  image: `${SITE_URL}/images/LCC-logo.png`,
  email: "support@lccinstitute.com",
  telephone: "+91 9009401613",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Parshuram Nagar",
    addressLocality: "Bhind",
    addressRegion: "Madhya Pradesh",
    postalCode: "477001",
    addressCountry: "IN",
  },
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    telephone: "+91 9009401613",
    email: "support@lccinstitute.com",
    availableLanguage: ["English", "Hindi"],
  },
};

export const websiteStructuredData: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: SITE_URL,
  name: SITE_NAME,
  publisher: { "@id": `${SITE_URL}/#organization` },
  inLanguage: "en-IN",
};
