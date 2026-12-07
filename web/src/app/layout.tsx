import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { CreditoEESolutions } from "@/components/CreditoEESolutions";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Control Vehicular", template: "%s · Control Vehicular" },
  description: "Software de control de flotillas y renta de unidades. Creado por EE Solutions.",
  authors: [{ name: "EE Solutions" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-900">
        {children}
        <CreditoEESolutions />
      </body>
    </html>
  );
}
