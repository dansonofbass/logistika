import RequestForm from "@/components/forms/LocalizedRequest";
import BackgroundSlideshow from "@/components/background/BackgroundSlideshow";
import { getTranslations } from "next-intl/server";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  return {
    title: `LOGISTIKA · ${t("headline")}`,
    description: t("subtitle"),
    ...(site
      ? {
          metadataBase: new URL(site),
          alternates: {
            canonical: `/${locale}`,
            languages: Object.fromEntries(
              ["en", "fa", "ru", "hy"].map((l) => [l, `/${l}`]),
            ),
          },
          openGraph: { title: "LOGISTIKA", description: t("subtitle") },
        }
      : {}),
  };
}
export default function Page() {
  return (
    <>
      <BackgroundSlideshow />
      <RequestForm />
    </>
  );
}
