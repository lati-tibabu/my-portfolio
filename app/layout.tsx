import type { Metadata } from "next";
import { DM_Serif_Display, Plus_Jakarta_Sans, Playwrite_ID, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import SiteHeader from "./components/SiteHeader";
import Footer from "./components/Footer";
import VisitorTracker from "./components/VisitorTracker";

const playwrite = Playwrite_ID({
  variable: "--font-logo",
});
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body" });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--font-heading" });
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com";

export const metadata: Metadata = {
  title: {
    default: "Lati Tibabu — Full Stack & Odoo ERP Developer",
    template: "%s | Lati Tibabu",
  },
  description:
    "Lati Tibabu builds scalable web apps, Odoo ERP solutions, and digital products. Based in Ethiopia, available for freelance work globally.",
  applicationName: "Lati Tibabu",
  keywords: [
    "Lati Tibabu",
    "Full Stack Developer",
    "Odoo ERP",
    "Odoo Themes",
    "Digital Products",
    "Next.js",
    "Python",
    "Ethiopia",
  ],
  authors: [{ name: "Lati Tibabu" }],
  creator: "Lati Tibabu",
  publisher: "Lati Tibabu",
  metadataBase: new URL(siteUrl),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Lati Tibabu — Full Stack & Odoo ERP Developer",
    description:
      "Lati Tibabu builds scalable web apps, Odoo ERP solutions, and digital products. Based in Ethiopia, available for freelance work globally.",
    url: "/",
    siteName: "Lati Tibabu",
    images: [
      {
        url: "/me4.png",
        width: 1200,
        height: 630,
        alt: "Lati Tibabu — Full Stack & Odoo ERP Developer",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Lati Tibabu — Full Stack & Odoo ERP Developer",
    description:
      "Lati Tibabu builds scalable web apps, Odoo ERP solutions, and digital products. Based in Ethiopia, available for freelance work globally.",
    images: ["/me4.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: "/favicon2.svg",
    shortcut: "/favicon.svg",
    apple: "/icon.png",
  },
};

const personStructuredData = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Lati Tibabu",
  jobTitle: "Full Stack and Odoo ERP Developer",
  url: siteUrl,
  sameAs: [
    "https://github.com/lati-tibabu",
    "https://linkedin.com/in/lati-tibabu",
    "https://x.com/TibabuLati",
    "https://facebook.com/lati.tibabu",
    "https://t.me/latitibabu",
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-portfolio-ui="classic" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{const saved=localStorage.getItem("portfolio-theme");document.documentElement.dataset.theme=saved==="dark"||saved==="light"?saved:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch{document.documentElement.dataset.theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}` }} />
      </head>
      <body
        suppressHydrationWarning
        className={`${playwrite.variable} ${jakarta.variable} ${dmSerif.variable} ${jetbrainsMono.variable} flex min-h-screen flex-col bg-[var(--color-background)] text-[var(--color-on-background)] antialiased transition-colors duration-200`}
      >
        <Script
          id="person-structured-data"
          type="application/ld+json"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(personStructuredData),
          }}
        />
        <a className="skip-link" href="#main-content">Skip to content</a>
        <SiteHeader />
        <VisitorTracker />
        <main id="main-content" tabIndex={-1} className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
