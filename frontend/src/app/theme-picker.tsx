"use client";

import { useEffect, useRef } from "react";
import { themeStorageKey } from "./theme";

export function ThemePicker() {
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const select = selectRef.current;
    if (select) {
      select.value = document.documentElement.dataset.theme ?? "system";
    }
  }, []);

  function changeTheme(preference: string) {
    if (preference === "system") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = preference;
    }

    try {
      localStorage.setItem(themeStorageKey, preference);
    } catch {
      // The current page can still apply the preference when storage is blocked.
    }
  }

  return (
    <label className="theme-picker">
      Theme
      <select
        defaultValue="system"
        onChange={(event) => changeTheme(event.currentTarget.value)}
        ref={selectRef}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
