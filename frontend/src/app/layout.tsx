import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalShell } from "../features/access/shell";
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
        <PortalShell>{children}</PortalShell>
      </body>
    </html>
  );
}
