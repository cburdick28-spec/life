import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lifespan: One life. Every choice.",
  description: "A text-based life simulator. Be born, make terrible decisions, build a dynasty. Everything unlocked, no ads.",
  applicationName: "Lifespan",
};

export const viewport: Viewport = {
  themeColor: "#0b0d17",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
