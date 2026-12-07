import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"] as const) {
  test(`company access in ${colorScheme} mode`, async ({ page }) => {
    const password = process.env.E2E_PASSWORD;
    if (!password) throw new Error("Set E2E_PASSWORD for the isolated browser fixture.");
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    await page.getByLabel("Username", { exact: true }).fill("browser-operator");
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Password", { exact: true }).press("Enter");
    await expect(page.getByRole("heading", { name: "Alpha Transport", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Operations and dispatch" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Fleet", exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "Operations and dispatch" }).click();
    await expect(page.getByRole("heading", { name: "Operations and dispatch", exact: true })).toBeVisible();
    await page.goto("/workspaces/fleet");
    await expect(page.getByRole("heading", { name: "Workspace unavailable" })).toBeVisible();
    await page.getByRole("link", { name: "Return to your account" }).click();
    await page.getByRole("combobox", { name: "Company", exact: true }).selectOption({ label: "Beta Transport" });
    await expect(page.getByRole("heading", { name: "Beta Transport", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Fleet", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Operations and dispatch" })).toHaveCount(0);
    await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption("dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    const response = await page.request.get("/api/v1/auth/session/");
    expect(response.status()).toBe(401);
  });
}
