import { NextResponse } from "next/server";
import { requestSchema } from "@/lib/validation/request";
import { validateAndCompressImages } from "@/lib/uploads/server";
import {
  GoogleIntegrationError,
  MAX_REQUEST_BYTES,
  orderIdFor,
  submitToGoogle,
} from "@/lib/integrations/google-apps-script";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(req: Request) {
  let data;
  try {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return NextResponse.json({ ok: false }, { status: 415 });
    if (Number(req.headers.get("content-length") || 0) > MAX_REQUEST_BYTES)
      return NextResponse.json({ ok: false }, { status: 413 });
    const reader = req.body?.getReader();
    if (!reader) return NextResponse.json({ ok: false }, { status: 400 });
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return NextResponse.json({ ok: false }, { status: 413 });
      }
      chunks.push(value);
    }
    const parsed = requestSchema.safeParse(
      JSON.parse(Buffer.concat(chunks).toString("utf8")),
    );
    if (!parsed.success)
      return NextResponse.json(
        { ok: false, error: "Invalid request" },
        { status: 400 },
      );
    data = parsed.data;
    await validateAndCompressImages(data);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request or image" },
      { status: 400 },
    );
  }
  const orderId = data.orderId ?? orderIdFor(data.idempotencyKey, data.orderDate);
  if (
    process.env.LOCAL_MOCK_MODE === "true" &&
    process.env.NODE_ENV !== "production"
  )
    return NextResponse.json({
      ok: true,
      persisted: true,
      mock: true,
      orderId: `MOCK-${orderId}`,
      notificationStatus: "Mock",
    });
  try {
    return NextResponse.json(await submitToGoogle(data));
  } catch (error) {
    const code =
      error instanceof GoogleIntegrationError ? error.code : "UNAVAILABLE";
    const status =
      code === "CONFIGURATION" ? 503 : code === "TIMEOUT" ? 504 : 502;
    return NextResponse.json(
      {
        ok: false,
        persisted: false,
        orderId,
        error:
          code === "CONFIGURATION"
            ? "Service not configured"
            : "Unable to confirm storage; retry the same request",
        retryable: code !== "CONFIGURATION",
      },
      { status },
    );
  }
}
