import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "PhoneKey — Type on your phone", template: "%s · PhoneKey" },
  description: "A free, open service that lets a TV or console borrow your phone keyboard—without an app, account, or pairing flow.",
  openGraph: {
    title: "PhoneKey — Type on your phone",
    description: "Send text from your phone to a TV or console—without an app, account, or pairing flow.",
    type: "website",
    images: [{ url: "/og.png", width: 1733, height: 907, alt: "PhoneKey connects a phone keyboard to the big screen" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "PhoneKey — Type on your phone",
    description: "Send text from your phone to a TV or console—without an app, account, or pairing flow.",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body></html>;
}
