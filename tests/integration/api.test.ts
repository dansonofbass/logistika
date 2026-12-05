import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { POST } from "../../src/app/api/requests/route";
import { valid } from "../fixture";
import { orderIdFor } from "../../src/lib/integrations/google-apps-script";
const req = (value: unknown) =>
  new Request("http://localhost/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
describe("request API", () => {
  it("validates before external calls", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(req({}));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      errorCode: "INVALID_REQUEST",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("requires explicit configuration", async () => {
    vi.stubEnv("GOOGLE_APPS_SCRIPT_URL", "");
    expect((await POST(req(valid))).status).toBe(503);
  });
  it("never enables mock storage in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOCAL_MOCK_MODE", "true");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_URL", "");
    expect((await POST(req(valid))).status).toBe(503);
  });
  it("reports persisted order even when notification failed", async () => {
    vi.stubEnv(
      "GOOGLE_APPS_SCRIPT_URL",
      "https://script.google.com/macros/s/test/exec",
    );
    vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", "test-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ok: true,
          persisted: true,
          orderId: orderIdFor(valid.idempotencyKey, valid.orderDate),
          notificationStatus: "Failed",
        }),
      ),
    );
    const result = await POST(req(valid));
    expect(await result.json()).toMatchObject({
      persisted: true,
      notificationStatus: "Failed",
    });
  });
  it("does not claim success on unconfirmed persistence", async () => {
    vi.stubEnv(
      "GOOGLE_APPS_SCRIPT_URL",
      "https://script.google.com/macros/s/test/exec",
    );
    vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", "test");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ ok: true, persisted: false })),
    );
    expect((await POST(req(valid))).status).toBe(502);
  });
  it("rejects disguised images", async () => {
    expect(
      (
        await POST(
          req({
            ...valid,
            products: [
              {
                ...valid.products[0],
                images: [
                  { name: "bad.webp", mime: "image/webp", data: "aGVsbG8=" },
                ],
              },
            ],
          }),
        )
      ).status,
    ).toBe(400);
  });
  it("limits streamed body size", async () =>
    expect((await POST(req({ data: "x".repeat(3000000) }))).status).toBe(413));
});
