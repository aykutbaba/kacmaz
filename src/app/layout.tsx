import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/sofia-sans";
import "@fontsource-variable/sofia-sans-extra-condensed";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Kaçmaz: kaçırılmayacak Xbox indirimleri",
    template: "%s | Kaçmaz",
  },
  description:
    "Xbox Türkiye mağazasındaki indirimleri sürekli tarar, en iyilerini sıralar ve diğer sitelerde yazılanlara bakıp oyunun alınıp alınmayacağını söyler.",
};

export const viewport: Viewport = { themeColor: "#107c10" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
