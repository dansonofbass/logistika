"use client";
/* eslint-disable @next/next/no-img-element */
import { useTranslations } from "next-intl";
import SupportContacts from "@/components/support/SupportContacts";
export default function Footer() {
  const t = useTranslations();
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-brand">
          <img
            src="/branding/logo.png"
            alt="LOGISTIKA"
            width="190"
            height="58"
            loading="lazy"
          />
          <p>{t("support.tagline")}</p>
        </div>
        <section className="footer-support" aria-label={t("support.heading")}>
          <h2>{t("support.heading")}</h2>
          <SupportContacts />
        </section>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} LOGISTIKA</span>
        <details>
          <summary>{t("privacy")}</summary>
          <p>{t("privacyText")}</p>
        </details>
        {process.env.NEXT_PUBLIC_CONTACT_EMAIL && (
          <a href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL}`}>
            {process.env.NEXT_PUBLIC_CONTACT_EMAIL}
          </a>
        )}
      </div>
    </footer>
  );
}
