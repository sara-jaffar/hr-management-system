import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Peoplewise | HR workspace",
  description: "A clear view of your people, attendance, and upcoming team moments.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
