import type { Metadata } from "next";
import { Manrope, Space_Grotesk } from "next/font/google";
import type { PropsWithChildren } from "react";

import "./globals.css";

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
});
const bodyFont = Manrope({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "AI Powered Resume Shortlister",
  description:
    "Paste a job description or upload a JD PDF and compare resume PDFs with cosine similarity and Gemini analysis.",
};

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
