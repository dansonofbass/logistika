import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  return url
    ? ["en", "fa", "ru", "hy"].map((locale) => ({
        url: `${url}/${locale}`,
        alternates: {
          languages: Object.fromEntries(
            ["en", "fa", "ru", "hy"].map((l) => [l, `${url}/${l}`]),
          ),
        },
      }))
    : [];
}
