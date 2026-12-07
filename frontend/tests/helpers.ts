import { expect, type Cookie, type Page } from "@playwright/test";

export function e2ePassword() {
	const password = process.env.E2E_PASSWORD;
	if (!password) throw new Error("Set E2E_PASSWORD for isolated fixtures.");
	return password;
}

export async function signIn(page: Page, username = "browser-admin") {
	await page.goto("/");
	await page.getByLabel("Username", { exact: true }).fill(username);
	await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
	await expect(page.getByRole("navigation", { name: "Your workspaces" })).toBeVisible();
}

const cachedSessions = new Map<string, Cookie[]>();

/**
 * Signs in through the UI once per user, then reuses that Django session for
 * later tests. Django throttles logins (10 per user per 15 minutes, successful
 * ones included), so tests that are not about signing in must not each log in.
 * Do not use it where a test changes or ends the session itself.
 */
export async function signInReusingSession(page: Page, username = "browser-admin") {
	const cookies = cachedSessions.get(username);
	if (!cookies) {
		await signIn(page, username);
		cachedSessions.set(username, await page.context().cookies());
		return;
	}
	await page.context().addCookies(cookies);
	await page.goto("/");
	await expect(page.getByRole("navigation", { name: "Your workspaces" })).toBeVisible();
}

const accountButton = (page: Page) =>
	page.getByRole("button", { name: /^Account menu for / });

export async function openAccountMenu(page: Page) {
	const button = accountButton(page);
	if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
	await expect(button).toHaveAttribute("aria-expanded", "true");
}

export async function setTheme(page: Page, theme: "system" | "light" | "dark") {
	await openAccountMenu(page);
	await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption(theme);
	await page.keyboard.press("Escape");
}

export async function signOut(page: Page) {
	await openAccountMenu(page);
	await page.getByRole("button", { name: "Sign out", exact: true }).click();
}
