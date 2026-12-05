"use client";
import { NextIntlClientProvider, useLocale } from "next-intl";
import { createContext, useState, useContext } from "react";
import en from "@/messages/en.json";
import fa from "@/messages/fa.json";
import ru from "@/messages/ru.json";
import hy from "@/messages/hy.json";
import RequestForm from "./RequestForm";
type Locale = "en" | "fa" | "ru" | "hy";
const dictionaries = { en, fa, ru, hy };
const LanguageContext = createContext<(locale: string) => void>(() => {});
export const useChangeLanguage = () => useContext(LanguageContext);
export default function LocalizedRequest() {
  const initial = useLocale() as Locale;
  const [locale, setLocale] = useState(initial);
  const change = (next: string) => {
    if (!(next in dictionaries)) return;
    const l = next as Locale;
    setLocale(l);
    history.replaceState(null, "", `/${l}`);
    document.documentElement.lang = l;
    document.documentElement.dir = l === "fa" ? "rtl" : "ltr";
    document.title = `LOGISTIKA · ${dictionaries[l].headline}`;
  };
  return (
    <LanguageContext.Provider value={change}>
      <NextIntlClientProvider locale={locale} messages={dictionaries[locale]}>
        <RequestForm />
      </NextIntlClientProvider>
    </LanguageContext.Provider>
  );
}
