// Explicit live verification: creates one clearly marked test order and invokes
// the backend's existing owner notification. Never run from the automated suite.
import nextEnv from "@next/env";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

nextEnv.loadEnvConfig(process.cwd());
if (
  !process.env.GOOGLE_APPS_SCRIPT_URL ||
  !process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() ||
  process.env.LOCAL_MOCK_MODE === "true"
) {
  console.error(
    "Live test skipped: configure the existing Google credentials and disable local mock mode.",
  );
  process.exit(1);
}
const testCase =
  process.argv.find((arg) => arg.startsWith("--case="))?.split("=")[1] ??
  "single";
if (!["single", "multiple", "image"].includes(testCase))
  throw Error("Unknown live verification case");
await mkdir(".local-verification", { recursive: true });
const marker = `.local-verification/google-${testCase}.json`;
let attempt;
try {
  attempt = JSON.parse(await readFile(marker, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT")
    throw Error(
      "Saved attempt unreadable; refusing to generate a replacement key",
    );
  attempt = { idempotencyKey: randomUUID() };
  await writeFile(marker, JSON.stringify(attempt, null, 2));
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  let captured;
  await page.route("**/api/requests", async (route) => {
    captured = attempt.body
      ? {
          ...attempt.body,
          orderDate:
            attempt.body.orderDate ?? route.request().postDataJSON().orderDate,
        }
      : {
          ...route.request().postDataJSON(),
          idempotencyKey: attempt.idempotencyKey,
        };
    // Once established, preserve the exact order ID as well as its random key.
    attempt.orderId ??=
      captured.orderId ??
      `LG-${captured.orderDate}-${captured.idempotencyKey.replaceAll("-", "").toUpperCase()}`;
    captured.orderId = attempt.orderId;
    attempt.body = captured;
    // Persist the stable attempt before sending it, so a timeout can be retried.
    await writeFile(marker, JSON.stringify(attempt, null, 2));
    await route.continue({ postData: JSON.stringify(captured) });
  });
  await page.goto("http://localhost:3000/en");
  await page
    .getByLabel("Product name")
    .fill("LOGISTIKA INTEGRATION TEST — DO NOT FULFILL");
  if (testCase === "image") {
    await page.locator("input[type=file]").setInputFiles({
      name: "logistika-test-reference.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 32, height: 24, channels: 3, background: "#cc3333" },
      })
        .png()
        .toBuffer(),
    });
    await page.locator(".previews img").waitFor();
  }
  if (testCase === "multiple") {
    await page.getByRole("button", { name: "Add another product" }).click();
    await page
      .locator('input[name="products.1.name"]')
      .fill("LOGISTIKA INTEGRATION TEST — second item");
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Destination country").fill("Armenia");
  await page.getByLabel("Destination city").fill("Yerevan");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Full name").fill("LOGISTIKA Integration Test");
  await page
    .getByLabel("Business / store")
    .fill("TEST RECORD — DO NOT FULFILL");
  await page
    .getByLabel("Email", { exact: false })
    .first()
    .fill("test@example.com");
  await page.getByLabel("International phone").fill("+37499123456");
  await page
    .getByLabel("Additional notes")
    .fill(
      "Authorized LOGISTIKA integration verification. Synthetic test record; do not fulfill.",
    );
  await page.getByLabel("I agree").check();
  await page
    .getByRole("button", { name: "Review your request", exact: true })
    .click();
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/requests") && r.request().method() === "POST",
    { timeout: 60_000 },
  );
  await page
    .getByRole("button", { name: "Submit request", exact: true })
    .click();
  const response = await responsePromise;
  const result = await response.json();
  attempt.lastResult = {
    status: response.status(),
    ok: result.ok === true,
    persisted: result.persisted === true,
    orderId: result.orderId,
    notificationStatus: result.notificationStatus,
    duplicate: result.duplicate,
    mock: result.mock === true,
  };
  await writeFile(marker, JSON.stringify(attempt, null, 2));
  console.log(JSON.stringify(attempt.lastResult));
  if (
    !response.ok() ||
    result.ok !== true ||
    result.persisted !== true ||
    result.mock
  )
    process.exitCode = 1;
  else {
    await page.getByText(result.orderId, { exact: true }).waitFor();
    console.log("Browser success screen confirmed.");
    // Same payload + same order ID; the existing backend must detect a duplicate.
    const retry = await fetch("http://localhost:3000/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(captured),
      signal: AbortSignal.timeout(55_000),
    });
    const duplicate = await retry.json();
    const verified =
      retry.ok &&
      duplicate.ok === true &&
      duplicate.persisted === true &&
      duplicate.orderId === result.orderId &&
      duplicate.duplicate === true;
    console.log(
      JSON.stringify({
        duplicateVerified: verified,
        orderId: duplicate.orderId,
        notificationStatus: duplicate.notificationStatus,
      }),
    );
    if (!verified) process.exitCode = 1;
  }
} catch {
  console.error(
    "Live verification incomplete. The saved attempt can be retried with the same key; inspect the Sheet before starting another order.",
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
