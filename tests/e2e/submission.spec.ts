import { test, expect, type Page } from "@playwright/test";
import en from "../../src/messages/en.json";
import fa from "../../src/messages/fa.json";
import ru from "../../src/messages/ru.json";
import hy from "../../src/messages/hy.json";
async function review(page: Page) {
  await page.goto("/en");
  await page.getByLabel("Product name").fill("Submission regression test");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Destination country").fill("Armenia");
  await page.getByLabel("Destination city").fill("Yerevan");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Full name").fill("Test User");
  await page
    .getByLabel("Email", { exact: false })
    .first()
    .fill("test@example.com");
  await page.getByLabel("International phone").fill("+37493561409");
  await page.getByLabel("I agree").check();
  await page
    .getByRole("button", { name: "Review your request", exact: true })
    .click();
}
for (const [locale, messages] of Object.entries({ en, fa, ru, hy }))
  test(`helpful timeout feedback and same-body retry in ${locale}`, async ({
    page,
  }) => {
    await review(page);
    await page.locator("header select").selectOption(locale);
    const attempts: unknown[] = [];
    await page.route("**/api/requests", async (route) => {
      attempts.push(route.request().postDataJSON());
      await route.fulfill(
        attempts.length === 1
          ? {
              status: 504,
              json: {
                ok: false,
                persisted: false,
                errorCode: "SUBMISSION_TIMEOUT",
              },
            }
          : {
              json: {
                ok: true,
                persisted: true,
                orderId: "LG-20261206-REGRESSION",
                notificationStatus: "Pending",
              },
            },
      );
    });
    await page
      .getByRole("button", { name: messages.submit, exact: true })
      .click();
    await expect(page.locator(".form-feedback")).toHaveText(
      messages.submission.SUBMISSION_TIMEOUT,
    );
    await expect(page.locator(".success-experience")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: messages.retry, exact: true }),
    ).toBeEnabled();
    await page
      .getByRole("button", { name: messages.retry, exact: true })
      .click();
    await expect(page.locator(".confirmation-reference code")).toHaveText(
      "LG-20261206-REGRESSION",
    );
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toEqual(attempts[1]);
  });
test("final schema rejection produces feedback instead of a silent Submit button", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, "randomUUID", {
      value: () => "invalid-internal-id",
    });
  });
  let requests = 0;
  await page.route("**/api/requests", async (route) => {
    requests++;
    await route.fulfill({ status: 500, json: { ok: false } });
  });
  await review(page);
  await page.getByRole("button", { name: en.submit, exact: true }).click();
  await expect(page.locator(".form-feedback")).toHaveText(en.validation);
  expect(requests).toBe(0);
  await expect(
    page.getByRole("button", { name: en.submit, exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByText("Submission regression test", { exact: true }),
  ).toBeVisible();
});
