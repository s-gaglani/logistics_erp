import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ThemePicker } from "./theme-picker";
import { restoreThemeScript } from "./theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Logistics ERP",
  description: "Company workspaces for logistics operations",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Apply the static theme script before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: restoreThemeScript }} />
      </head>
      <body>
        <header className="site-header">
          <div className="header-content">
            <span className="brand">Logistics ERP</span>
            <ThemePicker />
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
