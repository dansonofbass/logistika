"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import SupportContacts from "@/components/support/SupportContacts";
import FormFeedback from "./FormFeedback";

export default function SuccessScreen({
  orderId,
  mock = false,
  onNewRequest,
}: {
  orderId: string;
  mock?: boolean;
  onNewRequest: () => void;
}) {
  const t = useTranslations();
  const heading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => heading.current?.focus(),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650,
    );
    return () => clearTimeout(timer);
  }, [orderId]);
  return (
    <div
      className="success-experience"
      role="region"
      aria-labelledby="confirmation-heading"
    >
      <p className="sr-only" role="status" aria-live="polite">
        {mock ? t("mockNotice") : t("confirmation.heading")} {orderId}
      </p>
      <div className="confirmation-mark" aria-hidden="true">
        <svg width="72" height="72" viewBox="0 0 72 72" fill="none">
          <circle cx="36" cy="36" r="34" stroke="#CC3333" strokeWidth="1.5" />
          <path
            d="m23 36 9 9 18-19"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength="1"
          />
        </svg>
      </div>
      <div className="confirmation-message">
        <h2 id="confirmation-heading" ref={heading} tabIndex={-1}>
          {t("confirmation.heading")}
        </h2>
        <p>{mock ? t("mockNotice") : t("confirmation.description")}</p>
      </div>
      <div className="confirmation-reference">
        <span>{t("confirmation.reference")}</span>
        <code dir="ltr">{orderId}</code>
        <button
          type="button"
          className="copy-reference"
          aria-label={copied ? t("copied") : t("confirmation.copy")}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(orderId);
              setCopied(true);
              setError("");
            } catch {
              setError(t("copyError"));
            }
          }}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="8" y="8" width="12" height="13" rx="2" />
            <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
          </svg>
          <span role="status">
            {copied ? t("copied") : t("confirmation.copy")}
          </span>
        </button>
        {error && <FormFeedback message={error} />}
      </div>
      <section
        className="confirmation-support"
        aria-labelledby="confirmation-support-heading"
      >
        <h3 id="confirmation-support-heading">{t("confirmation.needHelp")}</h3>
        <p>{t("confirmation.supportMessage")}</p>
        <SupportContacts variant="success" orderId={orderId} />
      </section>
      <div className="confirmation-new">
        <button className="primary" type="button" onClick={onNewRequest}>
          {t("confirmation.newRequest")}
        </button>
      </div>
    </div>
  );
}
