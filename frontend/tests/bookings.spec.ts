import { expect, test } from "@playwright/test";
import { signInReusingSession } from "./helpers";

const root = "/workspaces/operations/bookings";
test("dispatcher saves an incomplete draft, resolves a conflict and confirms one shipment", async ({
	page,
}) => {
	await signInReusingSession(page, "browser-operator");
	await page
		.getByRole("link", { name: "Operations and dispatch", exact: true })
		.click();
	const name = `Booking customer ${Date.now()}`;
	await page.getByRole("button", { name: "Add customer" }).click();
	await page.getByLabel("Customer code").fill(`BOOK-${Date.now()}`);
	await page.getByLabel("Customer name").fill(name);
	await page.getByRole("button", { name: "Save record" }).click();
	await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
	await page.getByRole("link", { name: "Orders & bookings" }).click();
	await page.getByRole("link", { name: "New booking" }).click();
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(
		page.getByText("Choose a customer before saving."),
	).toBeVisible();
	await page.getByLabel("Search customers").fill(name);
	await page.getByLabel("Customer (required)").selectOption({
		label:
			(await page
				.getByRole("option", { name: new RegExp(name) })
				.textContent()) ?? "",
	});
	await page.getByRole("button", { name: "Save draft" }).click();
	await page.getByRole("button", { name: "Confirm booking" }).click();
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"Pickup address",
	);
	const detailUrl = page.url();
	await page.getByRole("link", { name: "Edit draft" }).click();
	await page.getByLabel("Pickup address").fill("First input");
	await page.screenshot({ path: test.info().outputPath("booking-form.png") });
	page.once("dialog", (dialog) => dialog.dismiss());
	await page.getByRole("button", { name: "Cancel", exact: true }).click();
	await expect(page.getByLabel("Pickup address")).toHaveValue("First input");
	const other = await page.context().newPage();
	await other.goto(`${detailUrl}edit/`);
	await other.getByLabel("Pickup address").fill("Test origin");
	await other.getByRole("button", { name: "Save draft" }).click();
	await expect(
		other.getByRole("heading", { name: "Booking details" }),
	).toBeVisible();
	await other.close();
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"changed",
	);
	await expect(page.getByLabel("Pickup address")).toHaveValue("First input");
	await page
		.getByRole("button", { name: "Discard my edits and reload" })
		.click();
	await expect(page.getByLabel("Pickup address")).toHaveValue("Test origin");
	await page.getByLabel("Delivery address").fill("Test destination");
	await page.getByLabel("Description", { exact: true }).fill("Synthetic cargo");
	await page.getByLabel("Quantity", { exact: true }).fill("4.125");
	await page.getByLabel("Unit", { exact: true }).fill("crates");
	await page.getByRole("button", { name: "Save draft" }).click();
	const confirmRoute = "**/api/v1/orders/*/confirm/";
	await page.route(
		confirmRoute,
		async (route) => {
			const response = await route.fetch();
			expect(response.status()).toBe(200);
			await route.abort("failed");
		},
		{ times: 1 },
	);
	await page.getByRole("button", { name: "Confirm booking" }).click();
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"Connection unavailable",
	);
	await page.getByRole("button", { name: "Confirm booking" }).click();
	await expect(
		page.getByText("Awaiting dispatch", { exact: true }),
	).toBeVisible();
	await page.reload();
	await expect(
		page.getByRole("heading", { name: "Shipment", exact: true }),
	).toBeVisible();
	await page.setViewportSize({ width: 360, height: 780 });
	await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBeTruthy();
	await page.screenshot({
		path: test.info().outputPath("booking-mobile-detail.png"),
		fullPage: true,
	});
	page.once("dialog", (dialog) => dialog.accept());
	await page.getByRole("button", { name: "Cancel booking" }).click();
	await expect(
		page.getByRole("button", { name: "Cancel booking" }),
	).toHaveCount(0);
	await page.getByRole("link", { name: /‹ Bookings/ }).click();
	await page.getByLabel("Search bookings").fill(name);
	await page.getByLabel("Status", { exact: true }).selectOption("cancelled");
	await page.getByRole("button", { name: "Apply" }).click();
	await expect(page.getByRole("row").filter({ hasText: name })).toContainText(
		"Cancelled",
	);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBeTruthy();
});
test("list recovers from a failed request and clears an empty search", async ({
	page,
}) => {
	await signInReusingSession(page, "browser-operator");
	await page.route(
		"**/api/v1/orders/?*",
		(route) =>
			route.fulfill({
				status: 503,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Bookings temporarily unavailable." }),
			}),
		{ times: 1 },
	);
	await page.goto(root);
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"Bookings temporarily unavailable",
	);
	await page.getByRole("button", { name: "Retry" }).click();
	await page
		.getByLabel("Search bookings")
		.fill(`NoMatchingBooking-${Date.now()}`);
	await page.getByRole("button", { name: "Apply" }).click();
	await expect(page.getByText("No matching bookings")).toBeVisible();
	await page.getByRole("button", { name: "Clear", exact: true }).click();
	await expect(page.getByLabel("Search bookings")).toHaveValue("");
});
test("fleet-only membership cannot open a direct booking form", async ({
	page,
}) => {
	await signInReusingSession(page, "browser-operator");
	await page
		.getByRole("combobox", { name: "Company", exact: true })
		.selectOption({ label: "Beta Transport" });
	await expect(
		page.getByRole("heading", { name: "Beta Transport", exact: true }),
	).toBeVisible();
	await page.goto(`${root}/new`);
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"do not have permission",
	);
	await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
	await page
		.getByRole("combobox", { name: "Company", exact: true })
		.selectOption({ label: "Alpha Transport" });
	await expect(
		page.getByRole("heading", { name: "Alpha Transport", exact: true }),
	).toBeVisible();
});
