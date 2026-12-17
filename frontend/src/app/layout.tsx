import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sentinel-Mem | Autonomous Incident Response & Post-Mortem Agent",
  description:
    "AI Incident Commander powered by Vectorize Hindsight persistent memory and Groq fast inference.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0b0c0e] text-zinc-100 antialiased selection:bg-amber-500/30 selection:text-amber-100"
      >
        {children}
      </body>
    </html>
  );
}
