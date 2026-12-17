import type { Metadata, Viewport } from "next";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "./globals.css";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const DESCRIPTION =
  "Unofficial student-made planner for IIT Bombay: running courses, pre-registration criteria with an eligibility check, minor baskets, past grading by semester and professor, and a clash-free timetable builder.";

export const metadata: Metadata = {
  metadataBase: new URL("https://tommy-sheth.github.io"),
  title: "Course Finder, IIT Bombay",
  description: DESCRIPTION,
  manifest: `${BASE}/manifest.webmanifest`,
  icons: { icon: `${BASE}/favicon.png`, apple: `${BASE}/apple-touch-icon.png` },
  openGraph: {
    title: "Course Finder, IIT Bombay",
    description: DESCRIPTION,
    url: `${BASE}/`,
    siteName: "Course Finder",
    images: [{ url: `${BASE}/og.png`, width: 1200, height: 630, alt: "Course Finder, IIT Bombay, Spring 2027" }],
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "Course Finder, IIT Bombay", description: DESCRIPTION, images: [`${BASE}/og.png`] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFBF8" },
    { media: "(prefers-color-scheme: dark)", color: "#121820" },
  ],
};

// Applies the saved theme before paint, so dark mode never flashes light.
const themeScript = `try{var t=localStorage.getItem('course-finder.theme');if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
