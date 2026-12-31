import type { MetadataRoute } from "next";

/**
 * A private application: crawlers stay away. The `X-Robots-Tag` header covers
 * the pages one would reach anyway.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
