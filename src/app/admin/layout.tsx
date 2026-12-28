import type { Metadata } from "next";
import type { ReactNode } from "react";
import { text } from "@/admin/text";
import { vazirmatn } from "@/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: text.title,
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="min-h-dvh font-sans leading-relaxed antialiased">{children}</body>
    </html>
  );
}
