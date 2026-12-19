import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MONO // Habit & Life OS",
  description:
    "Calm, 5mm grid-paper digital bullet journal, habit matrix, and daily reflection OS with multi-user accounts and Supabase cloud sync.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MONO",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F7F4" },
    { media: "(prefers-color-scheme: dark)", color: "#141518" },
  ],
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("mono-theme");var resolved=(t==="dark"||t==="light")?t:"light";document.documentElement.setAttribute("data-theme",resolved);var m=document.querySelector('meta[name="color-scheme"]');if(m){m.setAttribute("content",resolved);}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="h-full overflow-x-clip bg-canvas text-ink">
        {children}
      </body>
    </html>
  );
}
