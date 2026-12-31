import { test, expect, type BrowserContext, type Page } from "@playwright/test";
function local(date: Date) { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
async function signIn(page: Page, organizer = false) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(organizer ? "organizer@demo.local" : "member@demo.local");
  await page.getByLabel("Password", { exact: true }).fill(organizer ? "DemoOrg!2026" : "DemoMember!2026");
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Equipment schedule" })).toBeVisible();
}
async function mutate(context: BrowserContext, path: string, data: unknown) {
  await context.request.get("/api/v1/auth/csrf");
  const token = (await context.cookies()).find(c => c.name === "XSRF-TOKEN");
  expect(token).toBeTruthy();
  return context.request.post(`/api/v1${path}`, { headers: { "X-XSRF-TOKEN": decodeURIComponent(token!.value) }, data });
}
async function testItem(context: BrowserContext) {
  const tag = `E2E-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
  const result = await mutate(context, "/organizer/equipment", { assetTag: tag, name: `Bench ${tag}`, category: "Test", description: "Synthetic browser-test fixture", maxLoanHours: 24 });
  expect(result.status()).toBe(201);
  return result.json() as Promise<{ id: string; name: string; assetTag: string }>;
}
async function reserveDialog(page: Page, name: string) {
  const card = page.getByTestId("equipment-card").filter({ hasText: name });
  await expect(card).toBeVisible();
  if (page.viewportSize()!.width < 768) await card.getByRole("button", { name: "Reserve", exact: true }).click();
  else { await card.locator(".equipment-select").click(); await page.getByRole("button", { name: "Reserve", exact: true }).click(); }
  await expect(page.getByRole("dialog")).toBeVisible();
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}
test("reserve, organizer pickup, and member return", async ({ browser, page, baseURL }) => {
  const organizer = await browser.newContext({ baseURL }); const orgPage = await organizer.newPage();
  try {
    await signIn(orgPage, true); const item = await testItem(organizer);
    await signIn(page); await reserveDialog(page, item.name);
    await page.getByRole("button", { name: "Start now", exact: true }).click();
    await page.getByRole("radiogroup", { name: "Duration", exact: true }).getByRole("radio", { name: "1h", exact: true }).click();
    await page.getByRole("textbox", { name: /Purpose/ }).fill("Browser test handoff");
    await page.getByRole("button", { name: "Confirm reservation" }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await page.getByRole("link", { name: "My reservations", exact: true }).click();
    let card = page.getByTestId("reservation-card").filter({ hasText: item.assetTag });
    await expect(card).toContainText("CONFIRMED"); await noOverflow(page);
    await orgPage.goto("/organizer");
    await orgPage.getByTestId("reservation-card").filter({ hasText: item.assetTag }).getByRole("button", { name: "Mark picked up" }).click();
    await expect(orgPage.getByTestId("reservation-card").filter({ hasText: item.assetTag })).toHaveCount(0);
    await page.reload(); card = page.getByTestId("reservation-card").filter({ hasText: item.assetTag });
    await expect(card).toContainText("CHECKED OUT"); await card.getByRole("button", { name: "Return", exact: true }).click();
    await expect(page.getByTestId("reservation-card").filter({ hasText: item.assetTag })).toContainText("RETURNED"); await noOverflow(page);
  } finally { await organizer.close(); }
});
test("inline overlap recovery and overdue suppression", async ({ browser, page, baseURL }) => {
  const organizer = await browser.newContext({ baseURL }); const orgPage = await organizer.newPage();
  try {
    await signIn(orgPage, true); const item = await testItem(organizer); await signIn(page);
    const start = new Date(); start.setDate(start.getDate() + 1); start.setHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 3600000);
    const created = await mutate(page.context(), "/reservations", { equipmentId: item.id, startAt: start.toISOString(), endAt: end.toISOString(), purpose: "Conflict fixture" });
    expect(created.status()).toBe(201);
    await reserveDialog(page, item.name);
    await page.getByLabel("Choose another date", { exact: true }).fill(local(start).split("T")[0]);
    await page.getByRole("radiogroup", { name: "Duration", exact: true }).getByRole("radio", { name: "1h", exact: true }).click();
    await page.getByRole("radiogroup", { name: "Start time", exact: true }).getByRole("radio", { name: /^10:00\s*AM$/ }).click();
    const selectionBefore = await page.locator(".selection-summary").textContent();
    await page.getByRole("button", { name: "Confirm reservation" }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText("already reserved");
    await expect(page.getByRole("button", { name: "Try next available time" })).toBeVisible();
    await page.getByRole("button", { name: "Try next available time" }).click();
    await expect(page.locator(".selection-summary")).not.toHaveText(selectionBefore ?? "");
    await noOverflow(page); await page.getByRole("button", { name: "Close reservation" }).click();
    await reserveDialog(page, "Wireless Mic Kit");
    await expect(page.getByRole("dialog")).toContainText("Overdue — return pending");
    await expect(page.getByRole("button", { name: "Try next available time" })).toHaveCount(0);
    await noOverflow(page);
  } finally { await organizer.close(); }
});

test("public schedule and one-click member demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Equipment schedule" })).toBeVisible();
  await expect(page.getByTestId("equipment-card").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Demo access" })).toContainText("Public preview");
  await page.getByRole("button", { name: "Try as Member", exact: true }).click();
  await expect(page.getByRole("link", { name: "My reservations", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Demo access" })).toHaveCount(0);
  await noOverflow(page);
});
