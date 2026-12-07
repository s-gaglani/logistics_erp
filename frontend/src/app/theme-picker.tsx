"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "../components/icons";
import styles from "./theme-picker.module.css";
import { themeStorageKey } from "./theme";

type Preference = "system" | "light" | "dark";
const icons: Record<Preference, IconName> = {
	system: "monitor",
	light: "sun",
	dark: "moon",
};

/**
 * Theme preference control. "system" removes the explicit attribute so the
 * operating-system preference applies; the inline script in the root layout
 * restores explicit choices before first paint.
 */
export function ThemePicker({ layout = "inline" }: { layout?: "inline" | "row" }) {
	const [preference, setPreference] = useState<Preference>("system");

	useEffect(() => {
		const stored = document.documentElement.dataset.theme;
		setPreference(stored === "light" || stored === "dark" ? stored : "system");
	}, []);

	function changeTheme(next: Preference) {
		setPreference(next);
		if (next === "system") {
			delete document.documentElement.dataset.theme;
		} else {
			document.documentElement.dataset.theme = next;
		}

		try {
			localStorage.setItem(themeStorageKey, next);
		} catch {
			// The current page can still apply the preference when storage is blocked.
		}
	}

	return (
		<div className={layout === "row" ? styles.row : styles.inline}>
			<label htmlFor="theme-preference" className={styles.label}>
				Theme
			</label>
			<div className={styles.control}>
				<Icon name={icons[preference]} size={16} />
				<select
					id="theme-preference"
					className={styles.select}
					value={preference}
					onChange={(event) => changeTheme(event.currentTarget.value as Preference)}
				>
					<option value="system">System</option>
					<option value="light">Light</option>
					<option value="dark">Dark</option>
				</select>
			</div>
		</div>
	);
}
