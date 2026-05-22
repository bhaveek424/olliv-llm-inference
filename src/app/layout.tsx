import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "LLM Inference Logging",
  description: "Chatbot and inference telemetry demo",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
