export const themeStorageKey = "logistics-erp-theme";

export const restoreThemeScript = `
  try {
    const preference = localStorage.getItem(${JSON.stringify(themeStorageKey)});
    if (preference === "light" || preference === "dark") {
      document.documentElement.dataset.theme = preference;
    }
  } catch {}
`;
