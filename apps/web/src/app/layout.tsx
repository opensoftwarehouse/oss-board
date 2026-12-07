import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { setLocale, t } from "@/i18n/generated";
import { Providers } from "./providers";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist" });
// Mono sets every label and value, above the fold included.
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

// The language comes from the request (the `locale` cookie, else
// Accept-Language), so every page renders per request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return {
    title: { default: "OSS", template: "%s · OSS" },
    description: t.app.meta.description,
    openGraph: { siteName: "OSS", locale: t.app.meta.ogLocale },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await setLocale();

  // next-themes puts the theme's class on <html> before the first paint, so
  // React's own class string is told to expect it.
  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`h-full font-sans antialiased ${sans.variable} ${mono.variable}`}
    >
      <body className="flex h-full min-h-0 flex-col">
        {/* Night is a dark-first scene (ADR 0014); light is one toggle away */}
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          disableTransitionOnChange
        >
          <Providers locale={locale}>{children}</Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}
