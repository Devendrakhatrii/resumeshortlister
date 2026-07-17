import type { Metadata } from "next";
import { Manrope, Space_Grotesk } from "next/font/google";
import type { PropsWithChildren } from "react";

import { Providers } from "@/app/providers";

import "./globals.css";

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
});
const bodyFont = Manrope({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Resume Shortlisting System",
  description:
    "AI-powered resume shortlisting with embeddings, pgvector, and Gemini analysis.",
};

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
