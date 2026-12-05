"use client";
import { useTranslations } from "next-intl";
import { contactConfig, whatsappUrl } from "@/config/contact";

function ContactIcon({ phone = false }: { phone?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {phone ? (
        <path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z" />
      ) : (
        <>
          <path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.5L3 20.5l1.4-4.8a8.5 8.5 0 1 1 16.1-4.1Z" />
          <path d="m8.2 7.4 1.5 3-1 1a8 8 0 0 0 3.8 3.5l1-1.2 2.8 1.4c-.4 1.5-1.7 2-3.2 1.6-3.7-1-6.8-4.3-7-6.9 0-1.4.7-2.2 2.1-2.4Z" />
        </>
      )}
    </svg>
  );
}
export default function SupportContacts({
  variant = "footer",
  orderId,
}: {
  variant?: "footer" | "success";
  orderId?: string;
}) {
  const t = useTranslations("support");
  const message = orderId
    ? t("whatsappOrder", { orderId })
    : t("whatsappMessage");
  return (
    <div className={`support-links support-links--${variant}`}>
      <a
        className="support-link"
        href={whatsappUrl(message)}
        target="_blank"
        rel="noopener noreferrer"
        referrerPolicy="no-referrer"
      >
        <ContactIcon />
        <span>
          <span>
            {t(variant === "success" ? "contactWhatsapp" : "whatsapp")}
          </span>
          <bdi dir="ltr">{contactConfig.whatsapp.display}</bdi>
        </span>
      </a>
      <a className="support-link" href={contactConfig.phone.url}>
        <ContactIcon phone />
        <span>
          <span>{t(variant === "success" ? "call" : "phone")}</span>
          <bdi dir="ltr">{contactConfig.phone.display}</bdi>
        </span>
      </a>
    </div>
  );
}
