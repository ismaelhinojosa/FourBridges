import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next"

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Four Bridges",
  description: "Immigration Consultancy",
  other: {
    "business-profile-verification":
      "a3xxL_tbNAhYb1tFjc1jPsEUymH8qq_-OqpfM-8Ws7Q",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html suppressHydrationWarning>
      <body className={`${inter.variable} ${poppins.variable}`}>
        {children}
        <Analytics />
      </body>
    </html>
  );
}