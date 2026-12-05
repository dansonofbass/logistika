import { test, expect, type Page } from "@playwright/test";
import en from "../../src/messages/en.json";
import fa from "../../src/messages/fa.json";
import ru from "../../src/messages/ru.json";
import hy from "../../src/messages/hy.json";
async function review(page: Page) {
  await page.goto("/en");
  await page.getByLabel("Product name").fill("Preview test product");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Destination country").fill("Armenia");
  await page.getByLabel("Destination city").fill("Yerevan");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Full name").fill("Preview Customer");
  await page
    .getByLabel("Email", { exact: false })
    .first()
    .fill("preview@example.com");
  await page.getByLabel("International phone").fill("+37499123456");
  await page.getByLabel("I agree").check();
  await page
    .getByRole("button", { name: "Review your request", exact: true })
    .click();
}

test("submitting disables duplicate actions and the slideshow stays mounted through confirmation", async ({
  page,
}) => {
  await review(page);
  const image = await page.locator(".background>img").first().elementHandle();
  const initial = await page
    .locator(".background>img")
    .evaluateAll((images) =>
      images
        .find((el) => getComputedStyle(el).opacity === "1")
        ?.getAttribute("src"),
    );
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let submissions = 0;
  await page.route("**/api/requests", async (route) => {
    submissions++;
    await gate;
    await route.fulfill({
      json: {
        ok: true,
        persisted: true,
        orderId: "LG-20261205-SLIDESHOWTEST",
        notificationStatus: "Sent",
      },
    });
  });
  await page.getByRole("button", { name: en.submit, exact: true }).click();
  await expect(
    page.getByRole("button", { name: en.submitting, exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".submission-spinner")).toBeVisible();
  expect(submissions).toBe(1);
  release();
  await expect(page.locator(".success-experience")).toBeVisible();
  expect(await image?.evaluate((el) => el.isConnected)).toBe(true);
  await page.waitForFunction(
    (src) => {
      const active = Array.from(
        document.querySelectorAll(".background>img"),
      ).find((el) => getComputedStyle(el).opacity === "1");
      return Boolean(active && active.getAttribute("src") !== src);
    },
    initial,
    { timeout: 14000 },
  );
  await expect(page.locator(".confirmation-reference code")).toHaveText(
    "LG-20261205-SLIDESHOWTEST",
  );
  expect(
    await page
      .locator(".overlay")
      .evaluate((el) => getComputedStyle(el).opacity),
  ).toBe("0.55");
});
test("opaque logo intro follows the 0.8 / 2.2 / 3 second timeline and restores interaction", async ({
  page,
}) => {
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  const intro = page.locator(".intro-preloader");
  await expect(intro).toHaveCount(1);
  const style = await intro.evaluate((el) => ({
    bg: getComputedStyle(el).backgroundColor,
    position: getComputedStyle(el).position,
    duration: getComputedStyle(el).animationDuration,
    delay: getComputedStyle(el).animationDelay,
  }));
  expect(style).toEqual({
    bg: "rgb(0, 0, 0)",
    position: "fixed",
    duration: "0.8s",
    delay: "2.2s",
  });
  await expect(intro.locator("img")).toHaveAttribute(
    "src",
    "/branding/logo.png",
  );
  expect(
    await intro.locator("img").evaluate((el) => getComputedStyle(el).objectFit),
  ).toBe("contain");
  expect(
    await page.locator("header").evaluate((el) => !!el.closest("[inert]")),
  ).toBe(true);
  await expect(intro).toHaveCount(0, { timeout: 4500 });
  expect(
    await page.locator("header").evaluate((el) => !!el.closest("[inert]")),
  ).toBe(false);
  await expect(page.locator("h1")).toBeFocused();
  await page.getByLabel("Product name").fill("Keep this product");
  await page.locator("header select").selectOption("fa");
  await expect(page.locator(".intro-preloader")).toHaveCount(0);
  await expect(page.locator('input[name="products.0.name"]')).toHaveValue(
    "Keep this product",
  );
  await page.locator("header select").selectOption("en");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".intro-preloader")).toHaveCount(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".intro-preloader")).toHaveCount(1);
});
test("reduced motion reveals content without waiting three seconds", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  await expect(page.locator(".intro-preloader")).toHaveCount(0, {
    timeout: 1000,
  });
  await expect(page.getByLabel("Product name")).toBeEditable();
});
for (const [locale, messages] of Object.entries({ en, fa, ru, hy }))
  test(`confirmed success and central contacts in ${locale}`, async ({
    page,
  }) => {
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await review(page);
    await page.locator("header select").selectOption(locale);
    await page.route("**/api/requests", (route) =>
      route.fulfill({
        json: {
          ok: true,
          persisted: true,
          orderId: "LG-20261205-CONFIRMED123456",
          notificationStatus: "Failed",
        },
      }),
    );
    await page
      .getByRole("button", { name: messages.submit, exact: true })
      .click();
    const success = page.getByRole("region", {
      name: messages.confirmation.heading,
    });
    await expect(success).toBeVisible();
    await expect(
      success.getByText(messages.confirmation.description),
    ).toBeVisible();
    await expect(
      success.getByRole("heading", { name: messages.confirmation.heading }),
    ).toBeFocused();
    const whatsapp = success.locator('a[href^="https://wa.me/"]');
    const url = new URL((await whatsapp.getAttribute("href"))!);
    expect(url.pathname).toBe("/37493561409");
    expect(url.searchParams.get("text")).toContain(
      "LG-20261205-CONFIRMED123456",
    );
    expect(url.searchParams.get("text")).not.toContain("preview@example.com");
    await expect(success.locator('a[href="tel:+37493561409"]')).toHaveCount(1);
    await expect(page.locator('footer a[href="tel:+37493561409"]')).toHaveCount(
      1,
    );
    await success
      .getByRole("button", { name: messages.confirmation.copy, exact: true })
      .click();
    await expect(
      success.getByText(messages.copied, { exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "LG-20261205-CONFIRMED123456",
    );
    await page
      .locator("header select")
      .selectOption(locale === "en" ? "fa" : "en");
    await expect(page.locator(".confirmation-reference code")).toHaveText(
      "LG-20261205-CONFIRMED123456",
    );
    await expect(page.locator(".intro-preloader")).toHaveCount(0);
    const another = locale === "en" ? fa : en;
    await page
      .getByRole("button", {
        name: another.confirmation.newRequest,
        exact: true,
      })
      .click();
    await expect(page.locator('input[name="products.0.name"]')).toHaveValue("");
    await expect(page.locator(".intro-preloader")).toHaveCount(0);
  });
test("unconfirmed persistence stays on the form with animated retry feedback", async ({
  page,
}) => {
  await review(page);
  await page.route("**/api/requests", (route) =>
    route.fulfill({
      json: { ok: true, persisted: false, orderId: "LG-NOT-SAVED" },
    }),
  );
  await page.getByRole("button", { name: en.submit, exact: true }).click();
  await expect(page.locator(".form-feedback")).toBeVisible();
  await expect(page.locator(".success-experience")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: en.retry, exact: true }),
  ).toBeEnabled();
  await expect(page.locator(".intro-preloader")).toHaveCount(0);
});
for (const width of [320, 375, 430, 768, 1024, 1440, 1920])
  test(`success and footer fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await review(page);
    await page.route("**/api/requests", (route) =>
      route.fulfill({
        json: {
          ok: true,
          persisted: true,
          orderId: "LG-20261205-0123456789ABCDEF0123456789ABCDEF",
          notificationStatus: "Sent",
        },
      }),
    );
    await page.getByRole("button", { name: en.submit, exact: true }).click();
    await expect(page.locator(".success-experience")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page.locator(".support-links--success a")).toHaveCount(2);
  });
