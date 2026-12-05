"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { RequestData } from "@/lib/validation/request";
type Image = RequestData["products"][number]["images"][number];
export default function ProductImagePreview({
  image,
  onRemove,
  onReplace,
  disabled,
}: {
  image: Image;
  onRemove: () => void;
  onReplace: (files: FileList | null) => void;
  disabled: boolean;
}) {
  const t = useTranslations();
  const [removing, setRemoving] = useState(false);
  const callback = useRef(onRemove);
  useEffect(() => {
    callback.current = onRemove;
  }, [onRemove]);
  useEffect(() => {
    if (!removing) return;
    const timer = setTimeout(
      () => {
        callback.current();
        setRemoving(false);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 150,
    );
    return () => clearTimeout(timer);
  }, [removing]);
  return (
    <div
      className={`image-preview${removing ? " image-preview--removing" : ""}`}
    >
      <img src={`data:${image.mime};base64,${image.data}`} alt={image.name} />
      <label className="replace-image">
        {t("replaceImage")}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || removing}
          onChange={(e) => {
            onReplace(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      <button
        type="button"
        aria-label={t("removeImage")}
        disabled={disabled || removing}
        onClick={() => setRemoving(true)}
      >
        ×
      </button>
    </div>
  );
}
