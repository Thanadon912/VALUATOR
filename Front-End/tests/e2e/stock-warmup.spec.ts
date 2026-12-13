import { expect, test } from "@playwright/test";

test("summary starts news and all valuation engines together; news does not wait for DCF", async ({ page }) => {
  test.setTimeout(120_000);
  const started = new Set<string>();
  let releaseNews = () => {};
  let releaseDcf = () => {};
  const newsGate = new Promise<void>((resolve) => { releaseNews = resolve; });
  const dcfGate = new Promise<void>((resolve) => { releaseDcf = resolve; });

  await page.route("**/api/stocks/TSLA/news", async (route) => {
    started.add("news");
    await newsGate;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ticker: "TSLA",
        status: "success",
        articles: [{
          id: 1,
          headline: "Tesla reports sourced company news",
          summary: "A test article for independent loading.",
          source: "Test provider",
          timestamp: Math.floor(Date.now() / 1000) - 60,
          url: "https://example.com/news",
          image: "",
          topic: "Company",
          relevance_score: 80,
        }],
      }),
    });
  });
  await page.route("**/api/v1/valuation/*?ticker=TSLA", async (route) => {
    const engine = new URL(route.request().url()).pathname.split("/").at(-1)!;
    started.add(engine);
    if (engine === "dcf") await dcfGate;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ticker: "TSLA", valuation_status: "MISSING_INPUT" }),
    });
  });

  try {
    await page.goto("/stocks/TSLA/summary", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expect.poll(() => [...started].sort(), { timeout: 60_000 }).toEqual([
      "asset-based", "dcf", "ddm", "news", "relative", "residual-income",
    ]);

    await page.getByRole("link", { name: "News" }).click();
    releaseNews();
    await expect(page.getByRole("heading", { name: "Tesla reports sourced company news" })).toBeVisible();
    expect(started.has("dcf")).toBe(true);
  } finally {
    releaseNews();
    releaseDcf();
  }
});

for (const entryPage of ["news", "valuation"] as const) {
  test(`opening ${entryPage} directly starts news and all valuation engines`, async ({ page }) => {
    const started: string[] = [];
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });

    await page.route("**/api/stocks/TSLA/news", async (route) => {
      started.push("news");
      await gate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ticker: "TSLA", status: "success", articles: [] }),
      });
    });
    await page.route("**/api/v1/valuation/*?ticker=TSLA", async (route) => {
      started.push(new URL(route.request().url()).pathname.split("/").at(-1)!);
      await gate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ticker: "TSLA", valuation_status: "MISSING_INPUT" }),
      });
    });

    try {
      await page.goto(`/stocks/TSLA/${entryPage}`, { waitUntil: "domcontentloaded" });
      await expect.poll(() => [...started].sort()).toEqual([
        "asset-based", "dcf", "ddm", "news", "relative", "residual-income",
      ]);
      expect(started).toHaveLength(6);
    } finally {
      release();
    }
  });
}
