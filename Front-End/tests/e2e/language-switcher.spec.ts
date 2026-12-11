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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ราคาบนตลาดกำลังบอกอะไรกับเรา");
  await expect(page.locator("html")).toHaveAttribute("lang", "th");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  await page.reload();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ราคาบนตลาดกำลังบอกอะไรกับเรา");
  await expect(page.locator("html")).toHaveAttribute("lang", "th");

  await english.click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("The market has a price.");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await thai.click();
  await page.getByRole("link", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบ" })).toBeVisible();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");

  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name: "หุ้นที่บันทึกในอุปกรณ์นี้" })).toBeVisible();
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");

  await page.goto("/stocks/TSLA/summary");
  const workspaceNav = page.getByRole("navigation", { name: "Stock workspace views" });
  for (const name of ["Summary", "News", "Valuation"]) {
    await expect(workspaceNav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(page.locator("html")).toHaveAttribute("lang", "th");
  await expect(language).toBeInViewport({ ratio: 1 });
  await expect(thai).toHaveAttribute("aria-pressed", "true");

  await english.click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(workspaceNav.getByRole("link", { name: "Summary", exact: true })).toBeVisible();
});

test("Thai mode keeps valuation tabs, model names, and assumption fields in English", async ({ page }) => {
  await page.goto("/stocks/TSLA/valuation");
  await page.getByRole("button", { name: "TH", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "th");

  const tabs = page.getByRole("tablist", { name: "Valuation views" });
  await expect(tabs.getByRole("tab", { name: "Valuation Overview" })).toContainText("Overview");
  await expect(tabs.getByRole("tab", { name: "DCF Intrinsic Deep-Dive" })).toContainText("DCF details");
  await expect(tabs.getByRole("tab", { name: "Simulation & Market Expectations" })).toContainText("Simulation and market expectations");
  await expect(page.getByRole("heading", { name: "เปรียบเทียบวิธีประเมินมูลค่า", exact: true })).toBeVisible();
  for (const name of [
    "Asset-Based Valuation",
    "Discounted Cash Flow (DCF)",
    "Dividend Discount Model (DDM)",
    "Relative Valuation",
    "Residual Income Model (RI)",
  ]) {
    await expect(page.getByRole("heading", { level: 3 }).filter({ hasText: name }).first()).toBeVisible();
  }

  await page.getByRole("button", { name: /^DCF assumptions/ }).click();
  for (const name of ["Stage 1 growth", "Perpetual growth", "Discount rate (WACC)"]) {
    await expect(page.getByRole("spinbutton", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "ใช้สมมติฐานนี้" })).toBeVisible();
});
