import { safeJsonLd } from "@/lib/safe-json-ld";
import SmoothScrollProvider from "@/src/components/animation/smooth-scroll";
import { MobileMenuProvider } from "@/src/context/MobileMenuContext";
import { fontVariables } from "@/src/utils/font";
import { ReactNode } from "react";
import type { Viewport, Metadata } from "next";
import { AppShell } from "@/src/components/layout/AppShell";
import { AppProviders } from "@/src/components/providers/AppProviders";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.masterhrms.com"),
  title: {
    template: "%s — MasterHRMS",
    default: "MasterHRMS — Enterprise HRMS, Payroll & Workforce Management",
  },
  description:
    "Manage your workforce with MasterHRMS. Simplify employee management, India statutory payroll (PF, ESIC, PT, TDS, Form 16), biometric attendance, leave, recruitment and HR operations in one enterprise HRMS platform.",
  applicationName: "MasterHRMS",
  keywords: [
    "MasterHRMS",
    "Enterprise HRMS India",
    "India Statutory Payroll Software",
    "EPF ESIC PT TDS Payroll",
    "Biometric Attendance ZKTeco eSSL",
    "Employee Self Service WhatsApp ESS",
    "India 4 Labour Codes Compliance",
    "Workforce Management Platform",
  ],
  authors: [{ name: "MasterHRMS — Webfamily Tech Solutions", url: "https://www.masterhrms.com" }],
  creator: "MasterHRMS",
  publisher: "Webfamily Tech Solutions",
  category: "Business Software",
  referrer: "strict-origin-when-cross-origin",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "MasterHRMS",
    url: "https://www.masterhrms.com",
    title: "MasterHRMS — Enterprise HRMS, Payroll & Workforce Management",
    description:
      "Manage your workforce with MasterHRMS. Simplify employee management, India statutory payroll, biometric attendance, leave, recruitment and HR operations in one secure enterprise HRMS platform.",
    images: [
      {
        url: "https://www.masterhrms.com/og-image.png",
        width: 1200,
        height: 630,
        alt: "MasterHRMS — Enterprise HRMS, Payroll & Workforce Management",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MasterHRMS — Enterprise HRMS, Payroll & Workforce Management",
    description:
      "Manage your workforce with MasterHRMS. Simplify employee management, India statutory payroll, biometric attendance, leave, recruitment and HR operations.",
    images: ["https://www.masterhrms.com/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.webp", sizes: "80x80", type: "image/webp" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.webmanifest",
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://www.masterhrms.com/#organization",
      name: "MasterHRMS",
      legalName: "Webfamily Tech Solutions",
      url: "https://www.masterhrms.com",
      logo: {
        "@type": "ImageObject",
        url: "https://www.masterhrms.com/logo.webp",
      },
      description:
        "Enterprise HRMS, India Statutory Payroll, Biometric Attendance & Workforce Management Platform.",
      contactPoint: [
        {
          "@type": "ContactPoint",
          contactType: "sales",
          email: "sales@masterhrms.com",
          areaServed: ["IN", "Global"],
          availableLanguage: ["English", "Hindi", "Tamil"],
        },
        {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: "support@masterhrms.com",
          areaServed: ["IN", "Global"],
        },
      ],
    },
    {
      "@type": "WebSite",
      "@id": "https://www.masterhrms.com/#website",
      name: "MasterHRMS",
      url: "https://www.masterhrms.com",
      publisher: { "@id": "https://www.masterhrms.com/#organization" },
      inLanguage: "en-IN",
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://www.masterhrms.com/#software",
      name: "MasterHRMS",
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Human Resources & Payroll Management",
      operatingSystem: "Web, Android, iOS",
      url: "https://www.masterhrms.com",
      publisher: { "@id": "https://www.masterhrms.com/#organization" },
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: "2999",
        highPrice: "18999",
        offerCount: "3",
      },
      description:
        "Unified Enterprise HRMS covering Core HR, India Statutory Payroll (EPF, ESIC, PT, TDS, Form 16, 4 Labour Codes), Biometric Attendance, Recruitment ATS, 360 Appraisals, and WhatsApp ESS.",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={fontVariables}
      data-theme="light"
      data-theme-mode="light"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head suppressHydrationWarning>
        <meta name="color-scheme" content="light" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(() => { try { window.__MHRMS_OFFLINE__ = typeof navigator !== 'undefined' ? !navigator.onLine : false; window.addEventListener('offline', () => { window.__MHRMS_OFFLINE__ = true; }); window.addEventListener('online', () => { window.__MHRMS_OFFLINE__ = false; }); const root = document.documentElement; const cs = localStorage.getItem('color-scheme'); const legacy = localStorage.getItem('theme'); const pref = cs || legacy; const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; const isDark = pref === 'dark' ? true : pref === 'system' ? sysDark : false; const themeStr = isDark ? 'dark' : 'light'; root.classList.toggle('dark', isDark); root.setAttribute('data-theme', themeStr); root.setAttribute('data-theme-mode', themeStr); const meta = document.querySelector('meta[name=\"color-scheme\"]'); if (meta) meta.setAttribute('content', pref === 'dark' ? 'dark' : pref === 'system' ? 'light dark' : 'light'); const stripExtAttrs = (el) => { if (!el || el.nodeType !== 1) return; if (el.hasAttribute('bis_skin_checked')) el.removeAttribute('bis_skin_checked'); if (el.hasAttribute('bis_register')) el.removeAttribute('bis_register'); }; const mo = new MutationObserver((muts) => { for (const m of muts) { if (m.type === 'attributes') stripExtAttrs(m.target); else if (m.addedNodes) { for (const n of m.addedNodes) { stripExtAttrs(n); if (n.querySelectorAll) n.querySelectorAll('[bis_skin_checked],[bis_register]').forEach(stripExtAttrs); } } } }); mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['bis_skin_checked', 'bis_register'] }); window.addEventListener('load', () => { document.querySelectorAll('[bis_skin_checked],[bis_register]').forEach(stripExtAttrs); setTimeout(() => mo.disconnect(), 4000); }, { once: true }); } catch {} })();",
          }}
        />
        <script
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData).replace(/</g, "\\u003c") }}
        />
      </head>
      <body className="isolate antialiased font-sans" suppressHydrationWarning>
        <noscript>
          <div className="bg-slate-900 px-4 py-2 text-center text-xs text-white">
            MasterHRMS works best with JavaScript enabled for interactive calculators, dashboards, and live workforce workflows.
          </div>
        </noscript>
        <AppProviders>
          <MobileMenuProvider>
            <SmoothScrollProvider>
              <AppShell>{children}</AppShell>
            </SmoothScrollProvider>
          </MobileMenuProvider>
        </AppProviders>
      </body>
    </html>
  );
}
