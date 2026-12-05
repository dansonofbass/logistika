import { test, expect } from "@playwright/test";
import sharp from "sharp";
for (const [locale, headline] of [
  ["en", "Tell us what you need."],
  ["fa", "به ما بگویید چه نیاز دارید."],
  ["ru", "Расскажите, что вам нужно."],
  ["hy", "Ասեք՝ ինչ է ձեզ անհրաժեշտ։"],
])
  test(`direct ${locale} route`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(headline);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
  });
test("products validate and survive back navigation", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await expect(page.getByLabel("Product name")).toBeFocused();
  await page.getByLabel("Product name").fill("Saffron");
  await page.getByRole("button", { name: "Add another product" }).click();
  await expect(page.locator(".product-card")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Remove", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByLabel("Product name")).toHaveValue("Saffron");
});
test("form, review and confirmed success", async ({ page }) => {
  await page.goto("/en");
  await page.getByLabel("Product name").fill("Pistachios");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Destination city").fill("Yerevan");
  await expect(page.locator('input[name="country"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Full name").fill("Test Customer");
  await page
    .getByLabel("Email", { exact: false })
    .first()
    .fill("test@example.com");
  await page.getByLabel("International phone").fill("+37494123456");
  await page.getByLabel("I agree").check();
  await page.getByRole("button", { name: "Review your request" }).click();
  await expect(page.getByText("Pistachios", { exact: true })).toBeVisible();
  const attempts: unknown[] = [];
  await page.route("**/api/requests", async (route) => {
    attempts.push(route.request().postDataJSON());
    if (attempts.length === 1) {
      await route.fulfill({
        status: 502,
        json: { ok: false, persisted: false, retryable: true },
      });
      return;
    }
    await route.fulfill({
      json: {
        ok: true,
        persisted: true,
        orderId: "LG-BROWSER-TEST",
        notificationStatus: "Failed",
      },
    });
  });
  await page
    .getByRole("button", { name: "Submit request", exact: true })
    .click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Back", exact: true }),
  ).toBeDisabled();
  for (const edit of await page
    .getByRole("button", { name: "Edit", exact: true })
    .all())
    await expect(edit).toBeDisabled();
  await page
    .getByRole("button", { name: "Retry same request", exact: true })
    .click();
  await expect(
    page.getByText("LG-BROWSER-TEST", { exact: true }),
  ).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toEqual(attempts[1]);
  expect(attempts[0]).toMatchObject({ country: "Armenia", city: "Yerevan" });
});
test("language switching keeps product and image data", async ({ page }) => {
  await page.goto("/en");
  await page.getByLabel("Product name").fill("Rare product");
  await page.locator("input[type=file]").setInputFiles({
    name: "pixel.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 4, height: 4, channels: 3, background: "#cc3333" },
    })
      .png()
      .toBuffer(),
  });
  await expect(page.locator(".previews img")).toHaveCount(1);
  await page.locator("header select").selectOption("fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator('input[name="products.0.name"]')).toHaveValue(
    "Rare product",
  );
  await expect(page.locator(".previews img")).toHaveCount(1);
  await page.locator("header select").selectOption("hy");
  await expect(page.locator("html")).toHaveAttribute("lang", "hy");
});
for (const width of [320, 375, 430, 768, 1024, 1440, 1920])
  test(`glass and no overflow at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const style = await page.locator(".glass").evaluate((el) => ({
      background: getComputedStyle(el).backgroundColor,
      blur: getComputedStyle(el).backdropFilter,
      opacity: getComputedStyle(el).opacity,
    }));
    expect(style.background).toBe("rgba(20, 20, 20, 0.5)");
    expect(style.blur).toBe("blur(10px)");
    expect(style.opacity).toBe("1");
  });
