import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./dashboard.css";
import "./bento.css";

export const metadata: Metadata = {
  title: "IDX Valuation",
  description: "Valuasi, laporan kuartalan, dan simulasi pembelian saham Indonesia.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
