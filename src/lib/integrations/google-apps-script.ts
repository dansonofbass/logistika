import { z } from "zod";
import { parsePhoneNumber } from "libphonenumber-js";
import type { RequestData } from "@/lib/validation/request";

export const GOOGLE_TIMEOUT_MS = 45_000;
const MAX_RESPONSE_BYTES = 64 * 1024;
export const MAX_REQUEST_BYTES = 3_000_000;
export class GoogleIntegrationError extends Error {
  constructor(
    public readonly code:
      "CONFIGURATION" | "RESPONSE" | "TIMEOUT" | "UNAVAILABLE" | "BACKEND",
    public readonly diagnostic?: {
      backendCode: string;
      stage: string;
      backendVersion: string;
    },
  ) {
    super(code);
  }
}
// Stable across instances, dates and retries; the UUID contributes 122 random bits.
export function orderIdFor(key: string, orderDate: string) {
  return `LG-${orderDate}-${key.replaceAll("-", "").toUpperCase()}`;
}

export function toGooglePayload(data: RequestData, secret: string) {
  return {
    secret,
    orderId: data.orderId ?? orderIdFor(data.idempotencyKey, data.orderDate),
    locale: data.locale,
    consent: data.consent,
    customer: {
      name: data.name,
      businessName: data.business,
      email: data.email,
      phone: parsePhoneNumber(data.phone)?.number ?? data.phone,
      preferredContact: data.contact.toLowerCase(),
    },
    delivery: {
      country: data.country,
      city: data.city,
      address: data.address,
      requestedDate: data.date,
      urgency: data.urgency.toLowerCase(),
    },
    notes: [
      data.notes,
      data.contact === "Telegram" && data.telegram
        ? `Telegram: ${data.telegram}`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    items: data.products.map((product) => ({
      name: product.name,
      quantity: product.quantity,
      unit: product.unit,
      notes: product.description,
      images: product.images.map((image, index) => ({
        filename: `${
          image.name
            .replace(/\.[^.]*$/, "")
            .replace(/[\\/\x00-\x1f]/g, "_")
            .slice(0, 120) || `image-${index + 1}`
        }.webp`,
        mimeType: image.mime,
        base64: image.data,
      })),
    })),
  };
}

const responseSchema = z.object({
  ok: z.literal(true),
  persisted: z.literal(true),
  orderId: z.string().min(4).max(100),
  duplicate: z.boolean().optional(),
  notificationStatus: z.string().max(80).optional(),
});
function endpoint(value: string | undefined) {
  if (!value) throw new GoogleIntegrationError("CONFIGURATION");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new GoogleIntegrationError("CONFIGURATION");
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "script.google.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname)
  )
    throw new GoogleIntegrationError("CONFIGURATION");
  return url;
}
function contentServiceDestination(location: string, previous: URL) {
  let url: URL;
  try {
    url = new URL(location, previous);
  } catch {
    throw new GoogleIntegrationError("RESPONSE");
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "script.googleusercontent.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.hash ||
    url.pathname !== "/macros/echo"
  )
    throw new GoogleIntegrationError("RESPONSE");
  return url;
}
async function readJson(response: Response, signal: AbortSignal) {
  if (
    !response.ok ||
    !response.headers
      .get("content-type")
      ?.toLowerCase()
      .includes("application/json")
  )
    throw new GoogleIntegrationError("RESPONSE");
  const reader = response.body?.getReader();
  if (!reader) throw new GoogleIntegrationError("RESPONSE");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    signal.throwIfAborted();
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new GoogleIntegrationError("RESPONSE");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new GoogleIntegrationError("RESPONSE");
  }
}
const backendFailureSchema = z.object({
  ok: z.literal(false),
  code: z
    .enum([
      "API_SECRET_CONFIGURATION",
      "AUTH_FAILED",
      "SCRIPT_PROPERTIES_FAILED",
      "SPREADSHEET_ACCESS_FAILED",
      "SHEET_READ_FAILED",
      "SHEET_MISSING",
      "SHEET_HEADERS_MISMATCH",
      "UPLOAD_FOLDER_CONFIGURATION",
      "DRIVE_ACCESS_FAILED",
      "UPLOAD_FOLDER_NOT_PRIVATE",
      "DRIVE_WRITE_FAILED",
      "IMAGE_INVALID",
      "IMAGE_SIZE_LIMIT",
      "IMAGE_SIGNATURE_INVALID",
      "SHEETS_WRITE_FAILED",
      "VALIDATION_FAILED",
      "REQUEST_SIZE_LIMIT",
      "JSON_INVALID",
      "BUSY",
      "INTERNAL_ERROR",
      "BACKEND_UNSPECIFIED",
    ])
    .catch("BACKEND_UNSPECIFIED"),
  stage: z
    .enum([
      "authenticate",
      "read_properties",
      "open_spreadsheet",
      "read_sheet",
      "check_headers",
      "open_upload_folder",
      "check_folder_privacy",
      "save_image",
      "decode_image",
      "validate_image",
      "save_children",
      "commit_order",
      "validate_order",
      "read_request",
      "parse_request",
      "acquire_lock",
      "internal",
      "unknown",
    ])
    .catch("unknown"),
  backendVersion: z
    .enum(["LG_BACKEND_20261205_2", "unversioned"])
    .catch("unversioned"),
});
function throwIfBackendRejected(value: unknown) {
  const error = backendFailureSchema.safeParse(value);
  if (error.success)
    throw new GoogleIntegrationError("BACKEND", {
      backendCode: error.data.code,
      stage: error.data.stage,
      backendVersion: error.data.backendVersion,
    });
}
async function googleJson(payload: Record<string, unknown>): Promise<unknown> {
  const initialUrl = endpoint(process.env.GOOGLE_APPS_SCRIPT_URL);
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
  if (!secret?.trim()) throw new GoogleIntegrationError("CONFIGURATION");
  const body = JSON.stringify({ ...payload, secret });
  if (Buffer.byteLength(body) > MAX_REQUEST_BYTES)
    throw new GoogleIntegrationError("RESPONSE");
  const signal = AbortSignal.timeout(GOOGLE_TIMEOUT_MS);
  try {
    let currentUrl = initialUrl;
    let response = await fetch(currentUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      redirect: "manual",
      signal,
      cache: "no-store",
    });
    for (
      let hop = 0;
      [301, 302, 303, 307, 308].includes(response.status);
      hop++
    ) {
      if (hop >= 2 || ![302, 303].includes(response.status))
        throw new GoogleIntegrationError("RESPONSE");
      const location = response.headers.get("location");
      if (!location) throw new GoogleIntegrationError("RESPONSE");
      const nextUrl = contentServiceDestination(location, currentUrl);
      await response.body?.cancel();
      currentUrl = nextUrl;
      response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal,
        cache: "no-store",
      });
    }
    return await readJson(response, signal);
  } catch (error) {
    if (
      signal.aborted ||
      (error instanceof Error &&
        ["TimeoutError", "AbortError"].includes(error.name))
    )
      throw new GoogleIntegrationError("TIMEOUT");
    if (error instanceof GoogleIntegrationError) throw error;
    throw new GoogleIntegrationError("UNAVAILABLE");
  }
}
export async function submitToGoogle(data: RequestData) {
  const payload = toGooglePayload(data, "");
  const value = await googleJson(payload);
  throwIfBackendRejected(value);
  const parsed = responseSchema.safeParse(value);
  if (!parsed.success || parsed.data.orderId !== payload.orderId)
    throw new GoogleIntegrationError("RESPONSE");
  const status = parsed.data.notificationStatus?.toLowerCase();
  const notificationStatus =
    status === "sent"
      ? "Sent"
      : status === "failed"
        ? "Failed"
        : ["pending", "sending"].includes(status ?? "")
          ? "Pending"
          : "Unknown";
  return {
    ok: true as const,
    persisted: true as const,
    orderId: payload.orderId,
    duplicate: parsed.data.duplicate ?? false,
    notificationStatus,
  };
}
// Server-only, authenticated, read-only probe. Not exposed by the public RFQ API.
export async function diagnoseGoogleBackend() {
  const value = await googleJson({ action: "diagnose" });
  throwIfBackendRejected(value);
  const result = z
    .object({
      ok: z.literal(true),
      diagnostic: z.literal(true),
      backendVersion: z.literal("LG_BACKEND_20261205_2"),
      spreadsheet: z.literal("accessible"),
      drive: z.enum(["accessible_private", "not_configured"]),
      notification: z.enum(["configured", "not_configured"]),
    })
    .safeParse(value);
  if (!result.success) throw new GoogleIntegrationError("RESPONSE");
  return result.data;
}
