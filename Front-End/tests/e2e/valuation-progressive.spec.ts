import { expect, test } from "@playwright/test";

test("ready valuation results render while quote and DCF wait, then DCF recovers", async ({ page }) => {
  test.setTimeout(120_000);
  let releaseQuote = () => {};
  let releaseDcf = () => {};
  let releaseRetry = () => {};
  let quoteStarted = false;
  let dcfRequests = 0;
  const quoteGate = new Promise<void>((resolve) => { releaseQuote = resolve; });
  const dcfGate = new Promise<void>((resolve) => { releaseDcf = resolve; });
  const retryGate = new Promise<void>((resolve) => { releaseRetry = resolve; });

  await page.route("**/api/stocks/TSLA/quote", async (route) => {
    quoteStarted = true;
    await quoteGate;
    await route.continue();
  });
  await page.route("**/api/v1/valuation/dcf?*", async (route) => {
    dcfRequests += 1;
    if (dcfRequests === 1) {
      await dcfGate;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Delayed DCF test failure" }),
      });
      return;
    }
    await retryGate;
    await route.continue();
  });

  try {
    await page.goto("/stocks/TSLA/valuation");
    const comparison = page.getByRole("region", { name: "Compare valuation methods" });
    await expect(comparison).toBeVisible();
    await expect.poll(() => quoteStarted).toBe(true);

    const assetRow = comparison.locator(".divide-y > div").filter({ hasText: "Asset-Based" });
    const dcfRow = comparison.locator(".divide-y > div").filter({ hasText: "Discounted Cash Flow" });
    await expect(assetRow).toContainText("Available", { timeout: 60_000 });
    await expect(assetRow.locator("p.font-mono").first()).toContainText("$");
    await expect(dcfRow).toContainText("Loading");
    await expect(dcfRow.locator("p.font-mono").first()).toHaveText("—");

    releaseDcf();
    await expect.poll(() => dcfRequests).toBe(2);
    await expect(dcfRow).toContainText("Loading");
    await expect(page.getByText(/API error 503: Delayed DCF test failure/).first()).toHaveCount(0);

    releaseRetry();
    await expect(dcfRow).toContainText("Available", { timeout: 60_000 });
    await expect(dcfRow.locator("p.font-mono").first()).toContainText("$");
  } finally {
    releaseQuote();
    releaseDcf();
    releaseRetry();
  }
});

test("DCF shows a terminal error, then loading during a manual retry", async ({ page }) => {
  let dcfRequests = 0;
  let releaseRetry = () => {};
  const retryGate = new Promise<void>((resolve) => { releaseRetry = resolve; });
  await page.route("**/api/v1/valuation/dcf?*", async (route) => {
    dcfRequests += 1;
    if (dcfRequests > 3) {
      await retryGate;
      await route.continue();
      return;
    }
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Capacity unavailable" }) });
  });

  try {
    await page.goto("/stocks/TSLA/valuation");
    const comparison = page.getByRole("region", { name: "Compare valuation methods" });
    const dcfRow = comparison.locator(".divide-y > div").filter({ hasText: "Discounted Cash Flow" });
    await expect(dcfRow).toContainText("Loading");
    await expect.poll(() => dcfRequests).toBe(3);
    await expect(dcfRow).toContainText("Error");
    const errorMessage = page.getByText(/API error 503: Capacity unavailable/).first();
    await expect(errorMessage).toBeVisible();

    await errorMessage.locator("..").getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => dcfRequests).toBe(4);
    await expect(dcfRow).toContainText("Loading");
    await expect(errorMessage).toHaveCount(0);
    releaseRetry();
    await expect(dcfRow).toContainText("Available", { timeout: 60_000 });
  } finally {
    releaseRetry();
  }
});
