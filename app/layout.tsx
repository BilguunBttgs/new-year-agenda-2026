import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Caveat } from "next/font/google";
import "./globals.css";

const gip = localFont({
  variable: "--font-gip",
  src: [
    { path: "./fonts/GIP-Light.otf", weight: "300" },
    { path: "./fonts/GIP-Regular.otf", weight: "400" },
    { path: "./fonts/GIP-Medium.otf", weight: "500" },
  ],
});

// Display font for titles. Demo cut has only A–Z/a–z; digits and punctuation fall back to GIP.
const moglan = localFont({ variable: "--font-moglan", src: "./fonts/Moglan_DEMO.ttf" });

// Handwriting for the resolution note; has Cyrillic so Mongolian resolutions look written too.
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: "New Year 2027",
  description: "Shake the snow globe to reveal next year's agenda and make your promises.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050816",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gip.variable} ${moglan.variable} ${caveat.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
