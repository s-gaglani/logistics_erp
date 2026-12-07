import { expect, test, type Page } from "@playwright/test";
import { openAccountMenu, setTheme, signIn, signInReusingSession } from "./helpers";

async function count(page: Page, path: string) {
	const response = await page.request.get(`/api/v1/${path}`);
	expect(response.status()).toBe(200);
	return (await response.json()).count as number;
}

test("launcher shows permission-aware workspace cards with real counts", async ({
	page,
}) => {
	await signInReusingSession(page, "browser-admin");
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alpha Transport");
	for (const name of ["Company administration", "Operations and dispatch", "Fleet"]) {
		await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
	}
	const ops = page.getByRole("list", { name: "Operations and dispatch shortcuts" });
	const customers = await count(page, "customers/?status=active");
	await expect(ops.getByRole("link", { name: /^Customers/ })).toContainText(String(customers));
	const vehicles = await count(page, "vehicles/?status=active");
	await expect(
		page
			.getByRole("list", { name: "Fleet shortcuts" })
			.getByRole("link", { name: /^Vehicles/ }),
	).toContainText(String(vehicles));
	const users = await count(page, "administration/members/");
	await expect(
		page
			.getByRole("list", { name: "Company administration shortcuts" })
			.getByRole("link", { name: /^Users/ }),
	).toContainText(String(users));

	// A dispatcher only sees the workspace their role grants, and no counts they cannot read.
	await page.context().clearCookies();
	await signIn(page, "browser-operator");
	await expect(page.getByRole("link", { name: "Operations and dispatch", exact: true })).toBeVisible();
	await expect(page.getByRole("link", { name: "Fleet", exact: true })).toHaveCount(0);
	await expect(page.getByRole("link", { name: "Company administration", exact: true })).toHaveCount(0);
	await expect(page.getByRole("list", { name: "Fleet shortcuts" })).toHaveCount(0);
});

test("shell persists across workspace navigation and marks the current page", async ({
	page,
}) => {
	await signInReusingSession(page);
	await page.getByRole("link", { name: "Operations and dispatch", exact: true }).click();
	const sidebar = page.getByRole("navigation", { name: "Workspaces", exact: true });
	await expect(sidebar).toBeVisible();
	await expect(sidebar.getByRole("link", { name: "Operations and dispatch" })).toHaveAttribute(
		"aria-current",
		"page",
	);
	await expect(page.getByRole("heading", { name: "Operations and dispatch", level: 1 })).toBeVisible();

	// The header node must survive client-side navigation: the shell is not remounted.
	await page.getByRole("banner").evaluate((node) => node.setAttribute("data-e2e", "kept"));
	await sidebar.getByRole("link", { name: "Fleet", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Fleet", level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/workspaces\/fleet\/?$/);
	await expect(sidebar.getByRole("link", { name: "Fleet", exact: true })).toHaveAttribute(
		"aria-current",
		"page",
	);
	await expect(page.getByRole("banner")).toHaveAttribute("data-e2e", "kept");

	await sidebar.getByRole("link", { name: "All workspaces" }).click();
	await expect(page.getByRole("navigation", { name: "Your workspaces" })).toBeVisible();
	await expect(page.getByRole("navigation", { name: "Workspaces", exact: true })).toHaveCount(0);
	await expect(page.getByRole("banner")).toHaveAttribute("data-e2e", "kept");
});

test("launcher shortcut opens the chosen directory", async ({ page }) => {
	await signInReusingSession(page);
	await page
		.getByRole("list", { name: "Operations and dispatch shortcuts" })
		.getByRole("link", { name: /^Vehicles/ })
		.click();
	await expect(page.getByRole("heading", { name: "Vehicles", exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: "Vehicles", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
});

test("unsaved changes protect sidebar navigation and sign out", async ({ page }) => {
	await signInReusingSession(page);
	await page.getByRole("link", { name: "Operations and dispatch", exact: true }).click();
	await page.getByRole("button", { name: "Add customer", exact: true }).click();
	await page.getByLabel("Customer name").fill("Unsaved navigation guard");
	await expect(page.getByText("Unsaved changes")).toBeVisible();
	const sidebar = page.getByRole("navigation", { name: "Workspaces", exact: true });

	page.once("dialog", (dialog) => dialog.dismiss());
	await sidebar.getByRole("link", { name: "Fleet", exact: true }).click();
	await expect(page).toHaveURL(/\/workspaces\/operations\/?$/);
	await expect(page.getByLabel("Customer name")).toHaveValue("Unsaved navigation guard");

	page.once("dialog", (dialog) => dialog.dismiss());
	await openAccountMenu(page);
	await page.getByRole("button", { name: "Sign out", exact: true }).click();
	await expect(page.getByLabel("Customer name")).toHaveValue("Unsaved navigation guard");

	page.once("dialog", (dialog) => dialog.accept());
	await sidebar.getByRole("link", { name: "Fleet", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Fleet", level: 1 })).toBeVisible();
	await expect(page.getByLabel("Customer name")).toHaveCount(0);
});

test("account menu closes with Escape and returns focus", async ({ page }) => {
	await signInReusingSession(page);
	const trigger = page.getByRole("button", { name: /^Account menu for / });
	await trigger.click();
	await expect(page.getByRole("combobox", { name: "Theme", exact: true })).toBeVisible();
	await expect(page.getByText("Alpha Transport · Company administrator")).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("combobox", { name: "Theme", exact: true })).toHaveCount(0);
	await expect(trigger).toBeFocused();
	await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("mobile navigation drawer opens, traps background and closes", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await signInReusingSession(page);
	await page.getByRole("link", { name: "Operations and dispatch", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Operations and dispatch", level: 1 })).toBeVisible();
	const fleetLink = page
		.getByRole("navigation", { name: "Workspaces", exact: true })
		.getByRole("link", { name: "Fleet", exact: true });
	await expect(fleetLink).toBeHidden();

	const menu = page.getByRole("button", { name: "Open navigation" });
	await menu.click();
	await expect(fleetLink).toBeVisible();
	await expect(page.getByRole("button", { name: "Close navigation" }).first()).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(fleetLink).toBeHidden();
	await expect(menu).toBeFocused();

	await menu.click();
	await fleetLink.click();
	await expect(page.getByRole("heading", { name: "Fleet", level: 1 })).toBeVisible();
	await expect(fleetLink).toBeHidden();
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("workspace cards show a visible keyboard focus indicator", async ({ page }) => {
	await signInReusingSession(page);
	for (let attempt = 0; attempt < 12; attempt += 1) {
		await page.keyboard.press("Tab");
		const label = await page.evaluate(() => document.activeElement?.textContent ?? "");
		if (label === "Company administration") break;
	}
	await expect(page.getByRole("link", { name: "Company administration", exact: true })).toBeFocused();
	const outline = await page.evaluate(() => {
		const style = getComputedStyle(document.activeElement as Element, "::after");
		return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
	});
	expect(outline.style).toBe("solid");
	expect(outline.width).toBeGreaterThanOrEqual(2);
});

test("light and dark themes change surfaces and reduced motion removes transitions", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await signInReusingSession(page);
	const luminance = () =>
		page.evaluate(() => {
			const channels = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number);
			if (!channels) throw new Error("Unreadable background colour");
			const [r, g, b] = channels;
			return (r + g + b) / 3;
		});
	await setTheme(page, "light");
	expect(await luminance()).toBeGreaterThan(200);
	await setTheme(page, "dark");
	expect(await luminance()).toBeLessThan(60);
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
	const motion = await page.evaluate(() =>
		getComputedStyle(document.documentElement).getPropertyValue("--dur-base").trim(),
	);
	expect(Number.parseFloat(motion)).toBe(0);
});

test("a layout-matched skeleton shows while the session loads", async ({ page }) => {
	await page.route("**/api/v1/auth/session/", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 700));
		await route.continue();
	});
	await page.goto("/");
	await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
	await expect(page.getByText("Loading your account…")).toBeAttached();
	await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
});
