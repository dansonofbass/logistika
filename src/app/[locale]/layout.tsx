import { NextIntlClientProvider } from "next-intl";
import "../globals.css";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { Manrope, Vazirmatn, Noto_Sans_Armenian } from "next/font/google";
import IntroPreloader from "@/components/layout/IntroPreloader";
const manrope = Manrope({
  subsets: ["latin", "cyrillic"],
  variable: "--font-main",
});
const persian = Vazirmatn({ subsets: ["arabic"], variable: "--font-fa" });
const armenian = Noto_Sans_Armenian({
  subsets: ["armenian"],
  variable: "--font-hy",
});
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!["en", "fa", "ru", "hy"].includes(locale)) notFound();
  return (
    <html lang={locale} dir={locale === "fa" ? "rtl" : "ltr"}>
      <body
        className={`${manrope.variable} ${persian.variable} ${armenian.variable}`}
      >
        <NextIntlClientProvider
          locale={locale}
          messages={await getMessages({ locale })}
        >
          <IntroPreloader>{children}</IntroPreloader>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
