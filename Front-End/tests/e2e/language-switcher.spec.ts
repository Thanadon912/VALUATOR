import { expect, test } from "@playwright/test";

test("the header language choice stays visible and carries into the workspace and sign-in", async ({ page }) => {
  const language = page.getByRole("banner").getByRole("group", { name: "Language / ภาษา" });
  const english = language.getByRole("button", { name: "EN", exact: true });
  const thai = language.getByRole("button", { name: "TH", exact: true });

  await page.goto("/");
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(english).toHaveAttribute("aria-pressed", "true");

  for (const width of [768, 767, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(language).toBeInViewport({ ratio: 1 });
  }
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(language).toBeInViewport({ ratio: 1 });
  await thai.click();
  await expect(thai).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("The market has a price.");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.reload();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบ" })).toBeVisible();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");

  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name: "หุ้นที่บันทึกในอุปกรณ์นี้" })).toBeVisible();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");

  await page.goto("/stocks/TSLA/summary");
  await expect(page.getByRole("link", { name: "ภาพรวม", exact: true })).toBeVisible();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");

  await english.click();
  await expect(page.getByRole("link", { name: "Summary", exact: true })).toBeVisible();
});
