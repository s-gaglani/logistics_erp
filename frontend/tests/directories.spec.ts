import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, username = "browser-admin") {
	const password = process.env.E2E_PASSWORD;
	if (!password) throw new Error("Set E2E_PASSWORD for isolated fixtures.");
	await page.goto("/");
	await page.getByLabel("Username", { exact: true }).fill(username);
	await page.getByLabel("Password", { exact: true }).fill(password);
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

for (const item of [
	{
		kind: "customer",
		title: "Customers",
		workspace: "Operations and dispatch",
		code: "Customer code",
		name: "Customer name",
		theme: "light",
	},
	{
		kind: "vehicle",
		title: "Vehicles",
		workspace: "Fleet",
		code: "Registration number",
		name: "Vehicle name",
		theme: "dark",
	},
	{
		kind: "driver",
		title: "Drivers",
		workspace: "Fleet",
		code: "Driver code",
		name: "Driver name",
		theme: "light",
	},
]) {
	test(`manage ${item.title.toLowerCase()} with archive and restore`, async ({
		page,
	}) => {
		await signIn(page);
		await page.getByLabel("Theme").selectOption(item.theme);
		await page.getByRole("link", { name: item.workspace, exact: true }).click();
		await page
			.getByRole("navigation", { name: "Directories", exact: true })
			.getByRole("button", { name: item.title, exact: true })
			.click();
		await expect(
			page.getByRole("heading", { name: item.title, exact: true }),
		).toBeVisible();
		const code = `SYN-${Date.now()}`;
		const name = `Synthetic ${item.kind} ${Date.now()}`;
		await page
			.getByRole("button", { name: `Add ${item.kind}`, exact: true })
			.click();
		await page.getByLabel(item.code).fill(code);
		await page.getByLabel(item.name).fill(name);
		if (item.kind === "customer") {
			await page.getByLabel("Contact name").fill("Synthetic contact");
			await page
				.getByLabel("Email", { exact: true })
				.fill("synthetic@example.test");
		}
		if (item.kind !== "vehicle")
			await page.getByLabel("Phone", { exact: true }).fill("+1 555 0100");
		await page
			.getByRole("button", { name: "Save record", exact: true })
			.click();
		await expect(page.getByRole("row").filter({ hasText: name })).toContainText(
			"Active",
		);

		await page
			.getByRole("button", { name: `Add ${item.kind}`, exact: true })
			.click();
		await page.getByLabel(item.code).fill(code.toLowerCase());
		await page.getByLabel(item.name).fill("Duplicate synthetic record");
		await page
			.getByRole("button", { name: "Save record", exact: true })
			.click();
		await expect(
			page.getByText(
				"This identifier already exists, including archived records.",
			),
		).toBeVisible();
		page.once("dialog", (dialog) => dialog.accept());
		await page.getByRole("button", { name: "Cancel", exact: true }).click();

		await page
			.getByRole("button", { name: `Edit ${name}`, exact: true })
			.click();
		await page.getByLabel("Active record", { exact: true }).uncheck();
		await page
			.getByRole("button", { name: "Save record", exact: true })
			.click();
		await expect(page.getByRole("row").filter({ hasText: name })).toHaveCount(
			0,
		);
		await page.getByLabel("Record status").selectOption("archived");
		await page.getByLabel("Search by name or identifier").fill(code);
		await page
			.getByRole("button", { name: "Apply filters", exact: true })
			.click();
		await expect(page.getByRole("row").filter({ hasText: name })).toContainText(
			"Archived",
		);
		await page
			.getByRole("button", { name: `Edit ${name}`, exact: true })
			.click();
		await page.getByLabel("Active record", { exact: true }).check();
		await page
			.getByRole("button", { name: "Save record", exact: true })
			.click();
		await expect(page.getByRole("row").filter({ hasText: name })).toHaveCount(
			0,
		);
		await page.getByLabel("Record status").selectOption("active");
		await page
			.getByRole("button", { name: "Apply filters", exact: true })
			.click();
		await expect(page.getByRole("row").filter({ hasText: name })).toContainText(
			"Active",
		);

		await page.setViewportSize({ width: 360, height: 780 });
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBeTruthy();
	});
}

test("dispatcher sees read-only fleet and preserves unsaved work", async ({
	page,
}) => {
	await signIn(page, "browser-operator");
	await page
		.getByRole("link", { name: "Operations and dispatch", exact: true })
		.click();
	await page.getByRole("button", { name: "Vehicles", exact: true }).click();
	await expect(
		page.getByText("Read-only access.", { exact: false }),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Add vehicle" })).toHaveCount(
		0,
	);
	await page.getByRole("button", { name: "Customers", exact: true }).click();
	await page.getByRole("button", { name: "Add customer", exact: true }).click();
	await page.getByLabel("Customer name").fill("Unsaved synthetic customer");
	page.once("dialog", (dialog) => dialog.dismiss());
	await page.getByRole("button", { name: "Vehicles", exact: true }).click();
	await expect(page.getByLabel("Customer name")).toHaveValue(
		"Unsaved synthetic customer",
	);
	page.once("dialog", (dialog) => dialog.dismiss());
	await page
		.getByRole("combobox", { name: "Company", exact: true })
		.selectOption({ label: "Beta Transport" });
	await expect(page.getByLabel("Customer name")).toHaveValue(
		"Unsaved synthetic customer",
	);
	page.once("dialog", (dialog) => dialog.accept());
	await page
		.getByRole("combobox", { name: "Company", exact: true })
		.selectOption({ label: "Beta Transport" });
	await expect(
		page.getByRole("link", { name: "Fleet", exact: true }),
	).toBeVisible();
	await page.getByRole("link", { name: "Fleet", exact: true }).click();
	await expect(
		page.getByRole("button", { name: "Add vehicle", exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Customers", exact: true }),
	).toHaveCount(0);
});

test("directory recovers from load failure and retains conflicting edits", async ({
	page,
}) => {
	await signIn(page);
	await page.route("**/api/v1/customers/?**", (route) =>
		route.fulfill({
			status: 503,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Temporarily unavailable." }),
		}),
	);
	await page
		.getByRole("link", { name: "Operations and dispatch", exact: true })
		.click();
	await expect(
		page
			.getByRole("region", { name: "Operational directories", exact: true })
			.getByRole("alert"),
	).toContainText("Temporarily unavailable.");
	await page.unroute("**/api/v1/customers/?**");
	await page.getByRole("button", { name: "Retry", exact: true }).click();
	await page.getByRole("button", { name: "Add customer", exact: true }).click();
	const name = `Conflict customer ${Date.now()}`;
	await page.getByLabel("Customer code").fill(`CON-${Date.now()}`);
	await page.getByLabel("Customer name").fill(name);
	await page.getByRole("button", { name: "Save record", exact: true }).click();
	await page.getByRole("button", { name: `Edit ${name}`, exact: true }).click();
	const response = await page.request.get(
		`/api/v1/customers/?search=${encodeURIComponent(name)}`,
	);
	const record = (await response.json()).results[0];
	const token = (await (await page.request.get("/api/v1/auth/csrf/")).json())
		.csrf_token;
	const update = await page.request.patch(`/api/v1/customers/${record.id}/`, {
		headers: { "X-CSRFToken": token },
		data: {
			expected_company_id: record.company_id,
			version: record.version,
			code: record.code,
			name: "Concurrent edit",
			is_active: true,
			contact_name: "",
			email: "",
			phone: "",
		},
	});
	expect(update.status()).toBe(200);
	await page.getByLabel("Customer name").fill("My unsaved edit");
	await page.getByRole("button", { name: "Save record", exact: true }).click();
	await expect(
		page
			.getByRole("region", { name: "Operational directories", exact: true })
			.getByRole("alert"),
	).toContainText("This record changed. Reload before saving.");
	await expect(page.getByLabel("Customer name")).toHaveValue("My unsaved edit");
	page.once("dialog", (dialog) => dialog.accept());
	await page
		.getByRole("button", { name: "All workspaces", exact: true })
		.click();
	await expect(
		page.getByRole("link", { name: "Operations and dispatch", exact: true }),
	).toBeVisible();
});
