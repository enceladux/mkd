import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MarkItDown Studio — local document converter",
  description: "Convert documents, URLs, and media into clean Markdown with Microsoft MarkItDown on your computer.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
