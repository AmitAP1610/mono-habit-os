import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MONO // Habit & Life OS",
  description:
    "Calm, 5mm grid-paper digital bullet journal, habit matrix, and daily reflection OS with local-first storage and Supabase cloud sync.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("mono-theme");var resolved=(t==="dark"||t==="light")?t:"light";document.documentElement.setAttribute("data-theme",resolved);var m=document.querySelector('meta[name="color-scheme"]');if(m){m.setAttribute("content",resolved);}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light" />
        <script
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="h-full overflow-x-clip bg-canvas text-ink">
        {children}
      </body>
    </html>
  );
}
