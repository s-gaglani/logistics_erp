import { expect, test } from "@playwright/test";

test("administrator manages company users", async ({ page }) => {
	const password = process.env.E2E_PASSWORD;
	if (!password) throw new Error("Set E2E_PASSWORD for isolated fixtures.");
	await page.goto("/");
	await page.getByLabel("Username", { exact: true }).fill("browser-admin");
	await page.getByLabel("Password", { exact: true }).fill(password);
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
	await page.getByRole("link", { name: "Company administration" }).click();
	await expect(
		page.getByRole("heading", { name: "Company users" }),
	).toBeVisible();

	await page.getByRole("button", { name: "Edit company", exact: true }).click();
	await page.getByLabel("Company name").fill("Updated Alpha");
	await page.getByRole("button", { name: "Save changes" }).click();
	await expect(
		page.getByRole("combobox", { name: "Company", exact: true }),
	).toContainText("Updated Alpha");
	await page.getByRole("button", { name: "Edit company", exact: true }).click();
	await page.getByLabel("Company name").fill("Alpha Transport");
	await page.getByRole("button", { name: "Save changes" }).click();

	const username = `test-member-${Date.now()}`;
	await page.getByRole("button", { name: "Add user", exact: true }).click();
	await page.getByLabel("Username", { exact: true }).fill(username);
	await page.getByLabel("Initial password").fill(password);
	await page.getByRole("button", { name: "Save changes" }).click();
	await expect(
		page.getByRole("row").filter({ hasText: username }),
	).toContainText("Dispatcher");
	await page
		.getByRole("button", { name: `Edit access for ${username}`, exact: true })
		.click();
	await page
		.getByRole("checkbox", { name: "Dispatcher", exact: true })
		.uncheck();
	await page
		.getByRole("checkbox", { name: "Fleet manager", exact: true })
		.check();
	await page.getByRole("checkbox", { name: "Company access active" }).uncheck();
	await page.getByRole("button", { name: "Save changes" }).click();
	const row = page.getByRole("row").filter({ hasText: username });
	await expect(row).toContainText("Suspended");
	await expect(row).toContainText("Fleet manager");

	await page
		.getByRole("button", { name: `Edit access for ${username}`, exact: true })
		.click();
	await page.getByRole("checkbox", { name: "Company access active" }).check();
	page.once("dialog", (dialog) => dialog.dismiss());
	await page.getByRole("button", { name: "Cancel", exact: true }).click();
	await expect(
		page.getByRole("button", { name: "Save changes" }),
	).toBeVisible();
	page.once("dialog", (dialog) => dialog.accept());
	await page.getByRole("button", { name: "Cancel", exact: true }).click();
	await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(
		0,
	);
	await page.setViewportSize({ width: 360, height: 780 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBeTruthy();
});
