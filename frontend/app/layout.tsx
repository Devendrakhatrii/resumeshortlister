import type { Metadata } from "next";
import { Manrope, Space_Grotesk } from "next/font/google";
import type { PropsWithChildren } from "react";

import { AuthProvider } from "@/lib/auth";
import "./globals.css";

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
});
const bodyFont = Manrope({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "AI Powered Resume Shortlisting",
  description:
    "Create a job, bulk-upload resumes, rank candidates against the role and notify your shortlist.",
};

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
