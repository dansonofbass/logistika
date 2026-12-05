"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import type { FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { requestSchema, type RequestData } from "@/lib/validation/request";
import { prepareImage } from "@/lib/uploads/client";
import { design } from "@/config/design";
import { useChangeLanguage } from "./LocalizedRequest";
import Footer from "@/components/layout/Footer";
import SuccessScreen from "./SuccessScreen";
import FormFeedback, { SubmissionSpinner } from "./FormFeedback";
import ProductImagePreview from "./ProductImagePreview";
import { submissionErrorCode } from "@/lib/validation/submission-errors";
const product = () => ({
  name: "",
  quantity: 1,
  unit: "kg" as const,
  description: "",
  images: [],
});
const languages = [
  ["en", "🇬🇧 English"],
  ["fa", "🇮🇷 فارسی"],
  ["ru", "🇷🇺 Русский"],
  ["hy", "🇦🇲 Հայերեն"],
];
export default function RequestForm() {
  const t = useTranslations();
  const locale = useLocale();
  const [step, setStep] = useState(0);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState("");
  const [mock, setMock] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<number | null>(null);
  const [logo, setLogo] = useState(true);
  const [confirmation, setConfirmation] = useState<{
    orderId: string;
    mock: boolean;
  } | null>(null);
  const [stepLeaving, setStepLeaving] = useState(false);
  const stepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const attemptedBody = useRef<string | null>(null);
  const [submissionLocked, setSubmissionLocked] = useState(false);
  const form = useForm<RequestData>({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      locale: locale as RequestData["locale"],
      orderDate: "",
      website: "",
      products: [product()],
      country: "",
      city: "",
      address: "",
      date: "",
      urgency: "STANDARD",
      name: "",
      business: "",
      email: "",
      phone: "",
      contact: "Email",
      telegram: "",
      notes: "",
      consent: false as unknown as true,
    },
  });
  const {
    register,
    control,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: "products",
  });
  const values = watch();
  useEffect(() => {
    setValue("idempotencyKey", crypto.randomUUID());
    setValue(
      "orderDate",
      new Date().toISOString().slice(0, 10).replaceAll("-", ""),
    );
  }, [setValue]);
  useEffect(() => {
    heading.current?.focus();
  }, [step, review, saved]);
  useEffect(() => () => clearTimeout(stepTimer.current), []);
  useEffect(() => {
    if (!confirmation) return;
    const timer = setTimeout(
      () => {
        setSaved(confirmation.orderId);
        setMock(confirmation.mock);
        setConfirmation(null);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250,
    );
    return () => clearTimeout(timer);
  }, [confirmation]);
  const navigate = (nextStep: number, nextReview = false) => {
    if (stepLeaving) return;
    clearTimeout(stepTimer.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(nextStep);
      setReview(nextReview);
      return;
    }
    setStepLeaving(true);
    stepTimer.current = setTimeout(() => {
      setStep(nextStep);
      setReview(nextReview);
      setStepLeaving(false);
    }, 150);
  };
  const busy = isSubmitting || confirmation !== null;
  const newRequest = () => {
    form.reset();
    attemptedBody.current = null;
    setSubmissionLocked(false);
    setValue("locale", locale as RequestData["locale"]);
    setValue("idempotencyKey", crypto.randomUUID());
    setValue(
      "orderDate",
      new Date().toISOString().slice(0, 10).replaceAll("-", ""),
    );
    setError("");
    setSaved("");
    setReview(false);
    setStep(0);
  };
  const changeLanguage = useChangeLanguage();
  const switchLocale = (next: string) => {
    setValue("locale", next as RequestData["locale"]);
    changeLanguage(next);
  };
  const move = async () => {
    const names =
      step === 0
        ? ["products"]
        : step === 1
          ? ["country", "city", "address", "date", "urgency"]
          : [
              "name",
              "business",
              "email",
              "phone",
              "contact",
              "telegram",
              "notes",
              "consent",
            ];
    if (
      await form.trigger(names as Parameters<typeof form.trigger>[0], {
        shouldFocus: true,
      })
    ) {
      setError("");
      if (step === 2) navigate(step, true);
      else navigate(step + 1);
    } else {
      setError(t("validation"));
      const candidates = (
        step === 0
          ? getValues("products").flatMap((_, index) => [
              `products.${index}.name`,
              `products.${index}.quantity`,
              `products.${index}.unit`,
            ])
          : names
      ) as FieldPath<RequestData>[];
      const invalid = candidates.find(
        (name) => form.getFieldState(name).invalid,
      );
      if (invalid) form.setFocus(invalid);
    }
  };
  const submit = form.handleSubmit(
    async (data) => {
      if (inFlight.current || confirmation) return;
      inFlight.current = true;
      // After an uncertain response, retry the identical payload and random key.
      // Editing is locked until persistence is confirmed or preflight rejects it.
      attemptedBody.current ??= JSON.stringify(data);
      setSubmissionLocked(true);
      setError("");
      try {
        const res = await fetch("/api/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: attemptedBody.current,
          signal: AbortSignal.timeout(55_000),
        });
        const result = await res.json();
        if (
          !res.ok ||
          result.ok !== true ||
          result.persisted !== true ||
          typeof result.orderId !== "string"
        ) {
          if ([400, 413, 415, 503].includes(res.status)) {
            attemptedBody.current = null;
            setSubmissionLocked(false);
          }
          setError(t(`submission.${submissionErrorCode(result.errorCode)}`));
          return;
        }
        setConfirmation({
          orderId: result.orderId,
          mock: Boolean(result.mock),
        });
      } catch (error) {
        setError(
          t(
            `submission.${error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name) ? "SUBMISSION_TIMEOUT" : "SUBMISSION_UNCONFIRMED"}`,
          ),
        );
      } finally {
        inFlight.current = false;
      }
    },
    () => {
      setError(t("validation"));
    },
  );
  const upload = async (
    index: number,
    files: FileList | null,
    replaceIndex?: number,
  ) => {
    if (!files) return;
    setUploading(index);
    setError("");
    try {
      const current = getValues(`products.${index}.images`);
      if (replaceIndex === undefined && current.length + files.length > 3)
        throw Error();
      if (replaceIndex !== undefined && files.length !== 1) throw Error();
      const images = await Promise.all(Array.from(files).map(prepareImage));
      const next =
        replaceIndex === undefined
          ? [...current, ...images]
          : current.map((image, i) => (i === replaceIndex ? images[0] : image));
      const proposed = getValues();
      const total = new TextEncoder().encode(
        JSON.stringify({
          ...proposed,
          products: proposed.products.map((p, i) =>
            i === index ? { ...p, images: next } : p,
          ),
        }),
      ).length;
      if (total > 3_000_000) throw Error();
      setValue(`products.${index}.images`, next, {
        shouldDirty: true,
      });
    } catch {
      setError(t("uploadError"));
    } finally {
      setUploading(null);
    }
  };
  const input = (
    name: keyof RequestData,
    label: string,
    type = "text",
    required = false,
  ) => (
    <label>
      {t(label)}
      {required && " *"}
      <input
        type={type}
        {...register(name)}
        aria-invalid={!!errors[name]}
        autoComplete={
          name === "name"
            ? "name"
            : name === "phone"
              ? "tel"
              : name === "email"
                ? "email"
                : "off"
        }
      />
      {errors[name] && <span className="field-error">{t("invalid")}</span>}
    </label>
  );
  const steps = ["products", "delivery", "contact"];
  return (
    <div
      className="site"
      style={
        {
          "--glass-alpha": design.GLASS_OPACITY,
          "--glass-blur": design.GLASS_BLUR,
          "--glass-border": design.GLASS_BORDER,
          "--glass-radius": design.GLASS_RADIUS,
          "--primary": design.PRIMARY_COLOR,
        } as React.CSSProperties
      }
    >
      <header>
        <a href={`/${locale}`} aria-label="LOGISTIKA">
          {logo ? (
            <img
              className="logo"
              src="/branding/logo.png"
              alt="LOGISTIKA"
              onError={() => setLogo(false)}
            />
          ) : (
            <span className="asset-missing">{t("logoPending")}</span>
          )}
        </a>
        <label className="language">
          <span className="sr-only">{t("language")}</span>
          <select value={locale} onChange={(e) => switchLocale(e.target.value)}>
            {languages.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main>
        <div className="intro">
          <span className="eyebrow">{t("eyebrow")}</span>
          <h1 tabIndex={-1} data-intro-focus>
            {t("headline")}
          </h1>
          <p>{t("subtitle")}</p>
        </div>
        <section
          className="glass"
          aria-label={t("request")}
          style={{
            backdropFilter: `blur(${design.GLASS_BLUR})`,
            WebkitBackdropFilter: `blur(${design.GLASS_BLUR})`,
          }}
        >
          {saved ? (
            <SuccessScreen
              orderId={saved}
              mock={mock}
              onNewRequest={newRequest}
            />
          ) : (
            <div
              className={`form-scene${confirmation ? " form-scene--exiting" : ""}`}
              inert={confirmation !== null}
            >
              <ol className="progress">
                {steps.map((s, i) => (
                  <li
                    key={s}
                    aria-current={step === i ? "step" : undefined}
                    className={i <= step ? "active" : ""}
                  >
                    <span>{i < step ? "✓" : i + 1}</span>
                    {t(s)}
                  </li>
                ))}
              </ol>
              <div className="progress-track" aria-hidden="true">
                <span style={{ width: `${((step + 1) / 3) * 100}%` }} />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (stepLeaving || confirmation) return;
                  if (review) void submit();
                  else void move();
                }}
                noValidate
              >
                <input
                  className="honeypot"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  {...register("website")}
                />
                <div
                  key={`${step}-${review}`}
                  className={`step-content${stepLeaving ? " step-content--leaving" : ""}`}
                  inert={stepLeaving}
                >
                  <div className="step-title">
                    <div>
                      <span className="eyebrow">
                        {t("step")} {step + 1} / 3
                      </span>
                      <h2 id="request-step-heading" ref={heading} tabIndex={-1}>
                        {t(review ? "review" : steps[step] + "Title")}
                      </h2>
                    </div>
                    <span className="private-label">{t("private")}</span>
                  </div>
                  {!review && step === 0 && (
                    <>
                      <p className="hint">{t("productsHelp")}</p>
                      {fields.map((field, index) => (
                        <article className="product-card" key={field.id}>
                          <div className="card-heading">
                            <h3>
                              {t("product")} {index + 1}
                            </h3>
                            {fields.length > 1 && (
                              <button
                                type="button"
                                className="text-button"
                                onClick={() => remove(index)}
                              >
                                {t("remove")}
                              </button>
                            )}
                          </div>
                          <label>
                            {t("productName")} *
                            <input
                              {...register(`products.${index}.name`)}
                              placeholder={t("productPlaceholder")}
                              aria-invalid={!!errors.products?.[index]?.name}
                            />
                          </label>
                          <div className="grid">
                            <label>
                              {t("quantity")} *
                              <input
                                type="number"
                                min="0.001"
                                step="any"
                                {...register(`products.${index}.quantity`, {
                                  valueAsNumber: true,
                                })}
                                aria-invalid={
                                  !!errors.products?.[index]?.quantity
                                }
                              />
                            </label>
                            <label>
                              {t("unit")} *
                              <select {...register(`products.${index}.unit`)}>
                                {[
                                  "kg",
                                  "g",
                                  "piece",
                                  "box",
                                  "carton",
                                  "package",
                                ].map((u) => (
                                  <option key={u} value={u}>
                                    {t(`units.${u}`)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label>
                            {t("description")}
                            <textarea
                              rows={2}
                              {...register(`products.${index}.description`)}
                              placeholder={t("descriptionPlaceholder")}
                            />
                          </label>
                          <div
                            className="upload"
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              void upload(index, e.dataTransfer.files);
                            }}
                          >
                            <label className="upload-label">
                              <span className="upload-icon">＋</span>
                              <strong role="status" aria-live="polite">
                                {uploading === index
                                  ? t("processing")
                                  : t("upload")}
                              </strong>
                              <span>{t("uploadHelp")}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                disabled={uploading !== null}
                                onChange={(e) => {
                                  void upload(index, e.target.files);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          </div>
                          <div className="previews">
                            {values.products[index]?.images.map((image, j) => (
                              <ProductImagePreview
                                key={j}
                                image={image}
                                disabled={uploading !== null}
                                onReplace={(files) => {
                                  void upload(index, files, j);
                                }}
                                onRemove={() =>
                                  setValue(
                                    `products.${index}.images`,
                                    getValues(
                                      `products.${index}.images`,
                                    ).filter((_, n) => n !== j),
                                    { shouldDirty: true },
                                  )
                                }
                              />
                            ))}
                          </div>
                          {errors.products?.[index] && (
                            <p className="field-error">{t("invalid")}</p>
                          )}
                        </article>
                      ))}
                      <button
                        type="button"
                        className="add-button"
                        disabled={fields.length >= 15}
                        onClick={() => append(product())}
                      >
                        ＋ {t("addProduct")}
                      </button>
                    </>
                  )}
                  {!review && step === 1 && (
                    <>
                      <div className="grid">
                        {input("country", "country", "text", true)}
                        {input("city", "city", "text", true)}
                      </div>
                      {input("address", "address")}
                      {input("date", "date", "date")}
                      <fieldset>
                        <legend>{t("urgency")}</legend>
                        <div className="urgencies">
                          {["ECONOMY", "STANDARD", "EXPRESS"].map((u) => (
                            <label
                              key={u}
                              className={values.urgency === u ? "selected" : ""}
                            >
                              <input
                                type="radio"
                                value={u}
                                {...register("urgency")}
                              />
                              <strong>{t(u)}</strong>
                              <span>{t(u + "Help")}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <p className="notice">{t("pricingNotice")}</p>
                    </>
                  )}
                  {!review && step === 2 && (
                    <>
                      <div className="grid">
                        {input("name", "fullName", "text", true)}
                        {input("business", "business")}
                      </div>
                      <div className="grid">
                        {input("email", "email", "email", true)}
                        {input("phone", "phone", "tel", true)}
                      </div>
                      <label>
                        {t("contactMethod")}
                        <select {...register("contact")}>
                          {["Phone", "Email", "WhatsApp", "Telegram"].map(
                            (c) => (
                              <option key={c} value={c}>
                                {t("methods." + c)}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      {values.contact === "Telegram" &&
                        input("telegram", "telegram")}
                      <label>
                        {t("notes")}
                        <textarea rows={3} {...register("notes")} />
                      </label>
                      <label className="consent">
                        <input
                          type="checkbox"
                          aria-invalid={!!errors.consent}
                          {...register("consent")}
                        />
                        <span>{t("consent")}</span>
                      </label>
                      {errors.consent && (
                        <p className="field-error">{t("invalid")}</p>
                      )}
                    </>
                  )}
                  {review && (
                    <div className="review">
                      <div className="card-heading">
                        <h3>{t("products")}</h3>
                        <button
                          type="button"
                          disabled={submissionLocked || stepLeaving}
                          onClick={() => {
                            navigate(0);
                          }}
                        >
                          {t("edit")}
                        </button>
                      </div>
                      {values.products.map((p, i) => (
                        <article key={i}>
                          <strong>{p.name}</strong>
                          <p>
                            {p.quantity} {t("units." + p.unit)}
                          </p>
                          <p>{p.description}</p>
                          <div className="previews">
                            {p.images.map((im, j) => (
                              <img
                                key={j}
                                src={`data:${im.mime};base64,${im.data}`}
                                alt={im.name}
                              />
                            ))}
                          </div>
                        </article>
                      ))}
                      <div className="card-heading">
                        <h3>{t("delivery")}</h3>
                        <button
                          type="button"
                          disabled={submissionLocked || stepLeaving}
                          onClick={() => {
                            navigate(1);
                          }}
                        >
                          {t("edit")}
                        </button>
                      </div>
                      <p>
                        {values.country}, {values.city}
                      </p>
                      <p>{values.address}</p>
                      <p>
                        {t(values.urgency)} · {values.date || t("flexible")}
                      </p>
                      <div className="card-heading">
                        <h3>{t("contact")}</h3>
                        <button
                          type="button"
                          disabled={submissionLocked || stepLeaving}
                          onClick={() => navigate(step)}
                        >
                          {t("edit")}
                        </button>
                      </div>
                      <p>
                        {values.name} · {values.business}
                      </p>
                      <p dir="ltr">
                        {values.email}
                        <br />
                        {values.phone}
                      </p>
                      <p>
                        {t("methods." + values.contact)} {values.telegram}
                      </p>
                      <p>{values.notes}</p>
                    </div>
                  )}
                </div>
                {error && <FormFeedback message={error} />}
                <div className="actions">
                  {step > 0 || review ? (
                    <button
                      type="button"
                      disabled={busy || submissionLocked || stepLeaving}
                      onClick={() => {
                        if (review) navigate(step);
                        else navigate(step - 1);
                        setError("");
                      }}
                    >
                      {t("back")}
                    </button>
                  ) : (
                    <span className="hint">{t("required")}</span>
                  )}
                  <button
                    className="primary"
                    type="submit"
                    disabled={busy || stepLeaving || uploading !== null}
                  >
                    {busy && <SubmissionSpinner />}
                    {busy
                      ? t("submitting")
                      : t(
                          review
                            ? submissionLocked
                              ? "retry"
                              : "submit"
                            : step === 2
                              ? "review"
                              : "continue",
                        )}
                  </button>
                  <span className="sr-only" role="status" aria-live="polite">
                    {busy ? t("submitting") : ""}
                  </span>
                </div>
              </form>
            </div>
          )}
        </section>
        <p className="under-form">{t("underForm")}</p>
      </main>
      <Footer />
    </div>
  );
}
