import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { POST } from "../../src/app/api/requests/route";
import { orderIdFor } from "../../src/lib/integrations/google-apps-script";
import { diagnoseGoogleBackend } from "../../src/lib/integrations/google-apps-script";
import { valid } from "../fixture";

const URL = "https://script.google.com/macros/s/test-deployment/exec";
const SECRET = "mock-server-secret";
const req = (data: unknown) =>
  new Request("http://localhost/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const saved = (patch = {}) =>
  Response.json({
    ok: true,
    persisted: true,
    orderId: orderIdFor(valid.idempotencyKey, valid.orderDate),
    notificationStatus: "Sent",
    ...patch,
  });
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("GOOGLE_APPS_SCRIPT_URL", URL);
  vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", SECRET);
  vi.stubEnv("LOCAL_MOCK_MODE", "false");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("existing production contract", () => {
  it("retains allowlisted error details from a backend without the optional version marker", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ ok: false, code: "BUSY", stage: "acquire_lock" }),
        ),
    );
    const response = await POST(req(valid));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      errorCode: "SERVICE_BUSY",
      retryable: true,
    });
    expect(JSON.parse(vi.mocked(console.error).mock.calls[0][0])).toMatchObject(
      { backendCode: "BUSY", stage: "acquire_lock" },
    );
  });
  it.each(["Pending", "Failed", "Sending"])(
    "preserves confirmed persistence when notification is %s",
    async (notificationStatus) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(saved({ notificationStatus })),
      );
      const response = await POST(req(valid));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        ok: true,
        persisted: true,
        notificationStatus:
          notificationStatus === "Sending" ? "Pending" : notificationStatus,
      });
    },
  );
  it("normalizes a formatted international number to the backend E.164 format", async () => {
    const fetcher = vi.fn().mockResolvedValue(saved());
    vi.stubGlobal("fetch", fetcher);
    expect(
      (await POST(req({ ...valid, phone: "+1 (213) 373-4253" }))).status,
    ).toBe(200);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).customer.phone).toBe(
      "+12133734253",
    );
  });
  it("records an allowlisted exact backend operation only in server logs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ok: false,
          persisted: false,
          backendVersion: "LG_BACKEND_20261205_2",
          code: "DRIVE_ACCESS_FAILED",
          stage: "open_upload_folder",
          error: `private ${SECRET}`,
        }),
      ),
    );
    const response = await POST(req(valid));
    expect(response.status).toBe(502);
    const body = await response.text();
    expect(body).not.toContain("open_upload_folder");
    expect(body).not.toContain(SECRET);
    const log = JSON.parse(vi.mocked(console.error).mock.calls[0][0]);
    expect(log).toMatchObject({
      backendCode: "DRIVE_ACCESS_FAILED",
      stage: "open_upload_folder",
    });
    expect(JSON.stringify(log)).not.toContain(SECRET);
  });
  it("does not infer a cause from the unversioned generic deployment response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ok: false,
          error: "Could not process request. Retry with same order ID.",
        }),
      ),
    );
    expect((await POST(req(valid))).status).toBe(502);
    expect(JSON.parse(vi.mocked(console.error).mock.calls[0][0])).toMatchObject(
      {
        backendCode: "BACKEND_UNSPECIFIED",
        stage: "unknown",
        backendVersion: "unversioned",
      },
    );
  });
  it("supports an authenticated read-only diagnostic with no order or image body", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        ok: true,
        diagnostic: true,
        backendVersion: "LG_BACKEND_20261205_2",
        spreadsheet: "accessible",
        drive: "accessible_private",
        notification: "configured",
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    expect((await diagnoseGoogleBackend()).diagnostic).toBe(true);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      secret: SECRET,
      action: "diagnose",
    });
  });
  it("preserves a valid existing order ID rather than generating a replacement", async () => {
    const original = `LG-${valid.idempotencyKey.replaceAll("-", "").toUpperCase()}`;
    const fetcher = vi.fn().mockResolvedValue(saved({ orderId: original }));
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(req({ ...valid, orderId: original }));
    expect(response.status).toBe(200);
    expect((await response.json()).orderId).toBe(original);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).orderId).toBe(original);
  });
  it("rejects a supplied ID that belongs to another submission key", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(
      (
        await POST(
          req({
            ...valid,
            orderId: "LG-20261205-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          }),
        )
      ).status,
    ).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("never changes an existing request ID when a retry crosses midnight", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-05T23:59:59Z"));
      const before = orderIdFor(valid.idempotencyKey, valid.orderDate);
      vi.setSystemTime(new Date("2026-12-06T00:01:00Z"));
      expect(orderIdFor(valid.idempotencyKey, valid.orderDate)).toBe(before);
      expect(before).toMatch(/^LG-\d{8}-[A-F0-9]{32}$/);
    } finally {
      vi.useRealTimers();
    }
  });
  it("does not contact Google with a missing secret", async () => {
    vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect((await POST(req(valid))).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not expose a backend authentication rejection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ok: false,
          persisted: false,
          error: `Invalid secret: ${SECRET}`,
        }),
      ),
    );
    const response = await POST(req(valid));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(SECRET);
  });
  it.each(["en", "fa", "ru", "hy"])(
    "maps the exact contract for %s",
    async (locale) => {
      const fetcher = vi.fn().mockResolvedValue(saved());
      vi.stubGlobal("fetch", fetcher);
      const res = await POST(
        req({ ...valid, locale, secret: "client-controlled-secret" }),
      );
      expect(res.status).toBe(200);
      const [url, init] = fetcher.mock.calls[0];
      expect(String(url)).toBe(URL);
      expect(init.redirect).toBe("manual");
      expect(JSON.parse(init.body)).toEqual({
        secret: SECRET,
        orderId: orderIdFor(valid.idempotencyKey, valid.orderDate),
        locale,
        consent: true,
        customer: {
          name: valid.name,
          businessName: valid.business,
          email: valid.email,
          phone: valid.phone,
          preferredContact: "email",
        },
        delivery: {
          country: valid.country,
          city: valid.city,
          address: "",
          requestedDate: "",
          urgency: "standard",
        },
        notes: "",
        items: [
          {
            name: valid.products[0].name,
            quantity: 1.5,
            unit: "kg",
            notes: "Raw",
            images: [],
          },
        ],
      });
      expect(await res.text()).not.toContain(SECRET);
    },
  );
  it("preserves the order ID and reports a duplicate without claiming another notification", async () => {
    const fetcher = vi
      .fn()
      .mockImplementationOnce(async () => saved())
      .mockImplementationOnce(async () =>
        saved({ duplicate: true, notificationStatus: "Failed" }),
      );
    vi.stubGlobal("fetch", fetcher);
    const first = await (await POST(req(valid))).json(),
      second = await (await POST(req(valid))).json();
    expect(second).toMatchObject({
      ok: true,
      persisted: true,
      orderId: first.orderId,
      duplicate: true,
      notificationStatus: "Failed",
    });
    expect(JSON.parse(fetcher.mock.calls[0][1].body).orderId).toBe(
      JSON.parse(fetcher.mock.calls[1][1].body).orderId,
    );
  });
  it("keeps the ID across uncertain network failure and successful retry", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(Error("sensitive upstream details"))
      .mockResolvedValueOnce(saved());
    vi.stubGlobal("fetch", fetcher);
    const first = await POST(req(valid));
    expect(first.status).toBe(502);
    const a = await first.json();
    const b = await (await POST(req(valid))).json();
    expect(a.orderId).toBe(b.orderId);
    expect(a.retryable).toBe(true);
    expect(JSON.stringify(a)).not.toContain("sensitive");
  });
  it("returns retryable 504 on timeout with the same ID", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValue(
        new DOMException("upstream secret details", "TimeoutError"),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(req(valid));
    expect(response.status).toBe(504);
    expect(await response.json()).toMatchObject({
      ok: false,
      orderId: orderIdFor(valid.idempotencyKey, valid.orderDate),
      retryable: true,
    });
    expect(fetcher.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
  it.each(["jpeg", "png", "webp"] as const)(
    "validates and forwards compressed %s images with their product",
    async (format) => {
      const bytes = await sharp({
        create: { width: 12, height: 8, channels: 3, background: "#cc3333" },
      })
        .toFormat(format)
        .toBuffer();
      const fetcher = vi.fn().mockResolvedValue(saved());
      vi.stubGlobal("fetch", fetcher);
      const data = {
        ...valid,
        products: [
          {
            ...valid.products[0],
            images: [
              {
                name: `reference.${format}`,
                mime: `image/${format}`,
                data: bytes.toString("base64"),
              },
            ],
          },
          { ...valid.products[0], name: "Second product", images: [] },
        ],
      };
      expect((await POST(req(data))).status).toBe(200);
      const payload = JSON.parse(fetcher.mock.calls[0][1].body);
      expect(payload.items[1].images).toEqual([]);
      const image = payload.items[0].images[0];
      expect(Object.keys(image).sort()).toEqual([
        "base64",
        "filename",
        "mimeType",
      ]);
      expect(image.filename).toBe("reference.webp");
      expect(image.mimeType).toBe("image/webp");
      const decoded = Buffer.from(image.base64, "base64");
      expect(decoded.length).toBeLessThan(2 * 1024 * 1024);
      expect((await sharp(decoded).metadata()).format).toBe("webp");
    },
  );
  it("rejects mismatched image MIME/signature before contacting Google", async () => {
    const bytes = await sharp({
      create: { width: 2, height: 2, channels: 3, background: "#080808" },
    })
      .png()
      .toBuffer();
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(
      (
        await POST(
          req({
            ...valid,
            products: [
              {
                ...valid.products[0],
                images: [
                  {
                    name: "bad.jpg",
                    mime: "image/jpeg",
                    data: bytes.toString("base64"),
                  },
                ],
              },
            ],
          }),
        )
      ).status,
    ).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([
    { ok: "true" },
    { persisted: false },
    { persisted: "true" },
    { orderId: "LG-OTHER" },
  ])(
    "requires confirmed persistence and the expected order ID: %o",
    async (patch) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(saved(patch)));
      expect((await POST(req(valid))).status).toBe(502);
    },
  );
  it("redacts all unknown notification text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(saved({ notificationStatus: SECRET })),
    );
    const response = await (await POST(req(valid))).json();
    expect(response.notificationStatus).toBe("Unknown");
    expect(JSON.stringify(response)).not.toContain(SECRET);
  });
});

describe("Google ContentService redirects", () => {
  const content =
    "https://script.googleusercontent.com/macros/echo?user_content_key=mock-key";
  it.each([302, 303])(
    "follows %s as GET without forwarding credentials",
    async (status) => {
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(null, { status, headers: { location: content } }),
        )
        .mockResolvedValueOnce(saved());
      vi.stubGlobal("fetch", fetcher);
      expect((await POST(req(valid))).status).toBe(200);
      const [url, init] = fetcher.mock.calls[1];
      expect(String(url)).toBe(content);
      expect(init.method).toBe("GET");
      expect(init.body).toBeUndefined();
      expect(init.headers).toBeUndefined();
      expect(init.redirect).toBe("manual");
      expect(init.signal).toBe(fetcher.mock.calls[0][1].signal);
    },
  );
  it.each([
    "https://evil.example/macros/echo",
    "https://script.googleusercontent.com.evil.example/macros/echo",
    "http://script.googleusercontent.com/macros/echo",
    "https://script.googleusercontent.com@evil.example/macros/echo",
    "https://user:pass@script.googleusercontent.com/macros/echo",
    "https://script.googleusercontent.com:444/macros/echo",
    "https://accounts.google.com/ServiceLogin",
    "https://script.googleusercontent.com/other",
  ])("blocks untrusted redirect %s", async (location) => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(null, { status: 302, headers: { location } }),
      );
    vi.stubGlobal("fetch", fetcher);
    expect((await POST(req(valid))).status).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each([307, 308])("never replays the POST body on %s", async (status) => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(null, { status, headers: { location: content } }),
      );
    vi.stubGlobal("fetch", fetcher);
    expect((await POST(req(valid))).status).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("limits redirect chains", async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(null, { status: 302, headers: { location: content } }),
      );
    vi.stubGlobal("fetch", fetcher);
    expect((await POST(req(valid))).status).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("rejects HTML login/error pages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>private details</html>", {
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );
    const response = await POST(req(valid));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("private details");
  });
  it("limits the response body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ data: "x".repeat(70000) })),
    );
    expect((await POST(req(valid))).status).toBe(502);
  });
});
