import type { Metadata, Viewport } from "next";

import { APP_DESCRIPTION, APP_NAME } from "@/lib/app";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
};

export const viewport: Viewport = {
  // Lets the layout extend under the iPhone notch and home indicator; the
  // screens pad themselves with env(safe-area-inset-*).
  viewportFit: "cover",
};

// The theme follows the system preference. This runs before the first paint,
// so a dark system never flashes the light theme, and keeps following the
// system if it changes while the app is open.
const themeScript = `(function(){try{var m=window.matchMedia("(prefers-color-scheme: dark)"),c=document.documentElement.classList;function a(){c.toggle("dark",m.matches)}a();m.addEventListener("change",a)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the theme script changes the class of <html>
    // before React hydrates.
    <html lang="fr" className="antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
