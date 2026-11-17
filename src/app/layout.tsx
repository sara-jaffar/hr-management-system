import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { parseTheme } from "@/lib/theme";
import { ThemeProvider } from "@/components/theme-context";

export const metadata: Metadata = {
  title: "Peoplewise | HR workspace",
  description: "A clear view of your people, attendance, and upcoming team moments.",
};

export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = parseTheme((await cookies()).get("theme")?.value);
  return (
    <html lang="en" data-scroll-behavior="smooth" data-theme={theme}>
      <body>
        <ThemeProvider initialTheme={theme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}