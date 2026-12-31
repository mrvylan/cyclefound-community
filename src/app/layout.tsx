import type { Metadata } from "next";
import { LEGAL_ORIGIN } from "@/lib/legal";
import { Archivo, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { AuthSessionSync } from "@/components/auth/AuthSessionSync";
import { RequireHandle } from "@/components/auth/RequireHandle";
import { CommunityDataSync } from "@/components/community/CommunityDataSync";
import { AnalyticsLoader, CookieSettings } from "@/components/CookieSettings";
import { DemoModeBanner } from "@/components/admin/DemoModeBanner";
import { DisplayNamePrompt } from "@/components/profile/DisplayNamePrompt";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SiteGate } from "@/components/SiteGate";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  axes: ["wdth"],
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(LEGAL_ORIGIN),
  title: {
    default: "Cycle Found — Community & Garages",
    template: "%s · Cycle Found",
  },
  description:
    "A community hub for bike people. Ask questions, document your garage, share what you know.",
  alternates: { canonical: LEGAL_ORIGIN },
  openGraph: {
    siteName: "Cycle Found",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${plexSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-ground font-sans text-ink">
        <SiteGate>
          <AuthProvider>
            <AuthSessionSync />
            <RequireHandle>
              <CommunityDataSync />
              <DemoModeBanner />
              <DisplayNamePrompt />
              <SiteHeader />
              <main className="flex-1">{children}</main>
              <SiteFooter />
              <CookieSettings />
              <AnalyticsLoader />
            </RequireHandle>
          </AuthProvider>
        </SiteGate>
      </body>
    </html>
  );
}
